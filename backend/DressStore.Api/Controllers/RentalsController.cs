using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

[Route("api/rentals"), Authorize]
public class RentalsController : ApiBase
{
    private readonly AppDbContext _db;
    private readonly RentalService _svc;
    private readonly PaymentGateway _gateway;

    public RentalsController(AppDbContext db, RentalService svc, PaymentGateway gateway) { _db = db; _svc = svc; _gateway = gateway; }

    private static DateOnly Today => DateOnly.FromDateTime(DateTime.Today);

    private IQueryable<Rental> Full => _db.Rentals
        .Include(r => r.Customer).Include(r => r.Dress).Include(r => r.Cashier)
        .Include(r => r.Inspection).ThenInclude(i => i!.Tailor)
        .Include(r => r.Payments);

    private static object View(Rental r) => new
    {
        r.Id, r.CustomerId, Customer = r.Customer?.Name, CustomerPhone = r.Customer?.Phone,
        r.DressId, Dress = r.Dress?.Name, DressBarcode = r.Dress?.Barcode, DressImage = r.Dress?.ImageUrl,
        Cashier = r.Cashier?.Name,
        r.StartDate, r.EndDate, r.PickupDate, r.ReturnDate,
        r.RentAmount, r.DepositAmount, r.FineAmount, r.RefundAmount, r.BalanceDue,
        r.IsPaid, r.BookedOnline, r.Status, r.CreatedAt,
        IsOverdue = r.Status == RentalStatus.Active && r.EndDate < Today,
        LateDays = r.Status == RentalStatus.Active ? Math.Max(0, Today.DayNumber - r.EndDate.DayNumber) : 0,
        Inspection = r.Inspection == null ? null : new { r.Inspection.Condition, r.Inspection.Notes, r.Inspection.LateDays, r.Inspection.LateFine, r.Inspection.DamageCost, r.Inspection.InspectedAt, Tailor = r.Inspection.Tailor?.Name },
        Payments = r.Payments.OrderBy(p => p.PaidAt).Select(p => new { p.Id, p.Amount, p.Method, p.Type, p.Reference, p.PaidAt }),
    };

    [HttpGet, Authorize(Roles = Roles.Staff)]
    public async Task<IActionResult> GetAll(RentalStatus? status, bool overdue = false, string? search = null)
    {
        var q = Full.AsQueryable();
        if (status.HasValue) q = q.Where(r => r.Status == status);
        if (overdue) { var t = Today; q = q.Where(r => r.Status == RentalStatus.Active && r.EndDate < t); }
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(r => r.Customer!.Name.Contains(search) || r.Customer.Phone.Contains(search) || r.Dress!.Name.Contains(search) || r.Dress.Barcode == search || r.Id.ToString() == search);
        var list = await q.OrderByDescending(r => r.CreatedAt).Take(300).ToListAsync();
        return Ok(list.Select(View));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var r = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (r == null) return NotFound();
        if (IsCustomer && r.CustomerId != CurrentUserId) return Forbid();
        return Ok(View(r));
    }

    [HttpGet("mine"), Authorize(Roles = Roles.Customer)]
    public async Task<IActionResult> Mine()
    {
        var list = await Full.Where(r => r.CustomerId == CurrentUserId).OrderByDescending(r => r.StartDate).ToListAsync();
        return Ok(list.Select(View));
    }

    /// <summary>Price and availability check before creating a rental (UC-01 steps 1–2).</summary>
    [HttpPost("quote"), AllowAnonymous]
    public async Task<IActionResult> Quote(RentalQuoteRequest req)
    {
        var d = await _db.Dresses.FindAsync(req.DressId);
        if (d == null) return NotFound();
        var error = Validate(d, req.StartDate, req.EndDate);
        if (error != null) return BadRequest(new { message = error });
        var free = await _svc.IsFreeAsync(d.Id, req.StartDate, req.EndDate);
        List<object> alternatives = new();
        if (!free)
        {
            // A1: suggest similar dresses (same category) free on those dates
            var alts = await _db.Dresses.Where(x => x.Id != d.Id && x.Category == d.Category && x.ForRent
                    && x.Status != DressStatus.Sold && x.Status != DressStatus.Retired
                    && !_db.Rentals.Any(r => r.DressId == x.Id && (r.Status == RentalStatus.Reserved || r.Status == RentalStatus.Active)
                                             && r.StartDate <= req.EndDate && r.EndDate >= req.StartDate))
                .Take(4).ToListAsync();
            alternatives = alts.Select(a => (object)new { a.Id, a.Name, a.Size, a.Color, a.RentPrice, a.ImageUrl }).ToList();
        }
        var rent = _svc.RentFor(d, req.StartDate, req.EndDate);
        return Ok(new { available = free, days = RentalService.Days(req.StartDate, req.EndDate), rent, deposit = d.DepositAmount, total = rent + d.DepositAmount, alternatives });
    }

    /// <summary>Counter rental: cashier creates the contract and takes payment (UC-01).</summary>
    [HttpPost, Authorize(Roles = Roles.Counter)]
    public async Task<IActionResult> Create(RentalCreateRequest req)
    {
        var d = await _db.Dresses.FindAsync(req.DressId);
        var c = await _db.Customers.FindAsync(req.CustomerId);
        if (d == null || c == null) return BadRequest(new { message = "Customer or dress not found." });
        var error = Validate(d, req.StartDate, req.EndDate);
        if (error != null) return BadRequest(new { message = error });
        if (!await _svc.IsFreeAsync(d.Id, req.StartDate, req.EndDate))
            return Conflict(new { message = "The dress is already booked on these dates." });

        var r = new Rental
        {
            CustomerId = c.Id, DressId = d.Id, CashierId = CurrentEmployeeId,
            StartDate = req.StartDate, EndDate = req.EndDate,
            RentAmount = _svc.RentFor(d, req.StartDate, req.EndDate), DepositAmount = d.DepositAmount,
        };
        _db.Rentals.Add(r);

        if (req.PaymentMethod.HasValue)
        {
            var payError = TakeRentAndDeposit(r, req.PaymentMethod.Value, req.CardLast4);
            if (payError != null) return BadRequest(new { message = payError });   // A2: card declined, nothing saved
        }
        await _db.SaveChangesAsync();
        return Ok(View((await Full.FirstAsync(x => x.Id == r.Id))));
    }

    /// <summary>Online reservation by a logged-in customer; paid later at the counter.</summary>
    [HttpPost("reserve"), Authorize(Roles = Roles.Customer)]
    public async Task<IActionResult> Reserve(OnlineReservationRequest req)
    {
        var d = await _db.Dresses.FindAsync(req.DressId);
        if (d == null) return NotFound();
        var error = Validate(d, req.StartDate, req.EndDate);
        if (error != null) return BadRequest(new { message = error });
        if (req.StartDate < Today.AddDays(1)) return BadRequest(new { message = "Online reservations start from tomorrow." });
        if (!await _svc.IsFreeAsync(d.Id, req.StartDate, req.EndDate))
            return Conflict(new { message = "The dress is already booked on these dates." });

        var r = new Rental
        {
            CustomerId = CurrentUserId, DressId = d.Id, StartDate = req.StartDate, EndDate = req.EndDate,
            RentAmount = _svc.RentFor(d, req.StartDate, req.EndDate), DepositAmount = d.DepositAmount, BookedOnline = true,
        };
        _db.Rentals.Add(r);
        await _db.SaveChangesAsync();
        return Ok(View(await Full.FirstAsync(x => x.Id == r.Id)));
    }

    [HttpPost("{id:int}/pay"), Authorize(Roles = Roles.Counter)]
    public async Task<IActionResult> Pay(int id, PayRequest req)
    {
        var r = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (r == null) return NotFound();
        if (r.IsPaid) return BadRequest(new { message = "Already paid." });
        if (r.Status != RentalStatus.Reserved) return BadRequest(new { message = "Only reserved rentals can be paid." });
        var payError = TakeRentAndDeposit(r, req.Method, req.CardLast4);
        if (payError != null) return BadRequest(new { message = payError });
        r.CashierId ??= CurrentEmployeeId;
        await _db.SaveChangesAsync();
        return Ok(View(r));
    }

    /// <summary>Customer collects the dress.</summary>
    [HttpPost("{id:int}/pickup"), Authorize(Roles = Roles.Counter)]
    public async Task<IActionResult> Pickup(int id)
    {
        var r = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (r == null) return NotFound();
        if (r.Status != RentalStatus.Reserved) return BadRequest(new { message = "Only reserved rentals can be picked up." });
        if (!r.IsPaid) return BadRequest(new { message = "Take the payment before handing over the dress." });
        if (r.Dress!.Status != DressStatus.Available) return BadRequest(new { message = $"The dress is currently {r.Dress.Status}." });
        r.Status = RentalStatus.Active;
        r.PickupDate = Today;
        r.Dress.Status = DressStatus.Rented;
        await _db.SaveChangesAsync();
        return Ok(View(r));
    }

    /// <summary>Preview of the return settlement before confirming (UC-02 steps 1–4).</summary>
    [HttpGet("{id:int}/return-preview"), Authorize(Roles = Roles.Staff)]
    public async Task<IActionResult> ReturnPreview(int id, decimal damageCost = 0)
    {
        var r = await _db.Rentals.FindAsync(id);
        if (r == null) return NotFound();
        var late = _svc.LateDays(r, Today);
        var lateFine = _svc.LateFine(late);
        var fine = lateFine + Math.Max(0, damageCost);
        return Ok(new { lateDays = late, lateFine, damageCost, fine, deposit = r.DepositAmount,
            refund = Math.Max(0, r.DepositAmount - fine), balanceDue = Math.Max(0, fine - r.DepositAmount), finePerDay = _svc.Settings.LateFinePerDay });
    }

    /// <summary>Return with inspection and deposit settlement (UC-02).</summary>
    [HttpPost("{id:int}/return"), Authorize(Roles = Roles.Staff)]
    public async Task<IActionResult> Return(int id, ReturnRequest req)
    {
        var r = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (r == null) return NotFound();
        if (r.Status != RentalStatus.Active) return BadRequest(new { message = "Only active rentals can be returned." });
        if (req.DamageCost < 0) return BadRequest(new { message = "Damage cost cannot be negative." });

        var lateDays = _svc.LateDays(r, Today);
        var lateFine = _svc.LateFine(lateDays);
        var damage = req.Condition == DressCondition.Good ? 0 : req.DamageCost;
        var fine = lateFine + damage;
        var tailorId = req.TailorId ?? (CurrentRole == Roles.Tailor ? CurrentUserId : null);

        r.Inspection = new Inspection { TailorId = tailorId, Condition = req.Condition, Notes = req.Notes, LateDays = lateDays, LateFine = lateFine, DamageCost = damage };
        r.ReturnDate = Today;
        r.FineAmount = fine;
        r.RefundAmount = Math.Max(0, r.DepositAmount - fine);
        r.BalanceDue = Math.Max(0, fine - r.DepositAmount);
        r.Status = RentalStatus.Returned;

        if (r.RefundAmount > 0)
            r.Payments.Add(new Payment { Amount = r.RefundAmount, Method = PaymentMethod.Cash, Type = PaymentType.Refund, ReceivedById = CurrentEmployeeId });
        if (Math.Min(fine, r.DepositAmount) > 0)
            r.Payments.Add(new Payment { Amount = Math.Min(fine, r.DepositAmount), Method = PaymentMethod.Cash, Type = PaymentType.Fine, Reference = "Deducted from deposit", ReceivedById = CurrentEmployeeId });

        // A1: fine above deposit — collect now if a method is given, else keep it as the customer's balance
        if (r.BalanceDue > 0 && req.BalanceMethod.HasValue)
        {
            var reference = "CASH";
            if (req.BalanceMethod == PaymentMethod.Card)
            {
                var (ok, refNo) = _gateway.Charge(r.BalanceDue, req.CardLast4);
                if (!ok) return BadRequest(new { message = "Card declined. Choose cash or leave the amount as a balance." });
                reference = refNo;
            }
            r.Payments.Add(new Payment { Amount = r.BalanceDue, Method = req.BalanceMethod.Value, Type = PaymentType.Fine, Reference = reference, ReceivedById = CurrentEmployeeId });
            r.BalanceDue = 0;
        }

        if (damage > 0)
        {
            r.Dress!.Status = DressStatus.InRepair;
            _db.Alterations.Add(new Alteration
            {
                DressId = r.DressId, RentalId = r.Id, TailorId = tailorId, Cost = damage, DueDate = Today.AddDays(3),
                Description = $"Repair after rental #{r.Id}: {req.Notes ?? req.Condition.ToString()}",
            });
        }
        else r.Dress!.Status = DressStatus.Available;

        await _db.SaveChangesAsync();
        return Ok(View(r));
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id)
    {
        var r = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (r == null) return NotFound();
        if (IsCustomer && (r.CustomerId != CurrentUserId || r.IsPaid)) return Forbid();
        if (CurrentRole == Roles.Tailor || CurrentRole == Roles.Sales) return Forbid();
        if (r.Status != RentalStatus.Reserved) return BadRequest(new { message = "Only reservations can be cancelled." });
        r.Status = RentalStatus.Cancelled;
        if (r.IsPaid)
            r.Payments.Add(new Payment { Amount = r.RentAmount + r.DepositAmount, Method = PaymentMethod.Cash, Type = PaymentType.Refund, Reference = "Cancellation", ReceivedById = CurrentEmployeeId });
        await _db.SaveChangesAsync();
        return Ok(View(r));
    }

    // ───── helpers ─────
    private string? Validate(Dress d, DateOnly from, DateOnly to)
    {
        if (!d.ForRent) return "This dress is not offered for rent.";
        if (d.Status is DressStatus.Sold or DressStatus.Retired) return "This dress is no longer available.";
        if (to < from) return "End date must be on or after the start date.";
        if (from < Today) return "Start date cannot be in the past.";
        if (RentalService.Days(from, to) > 14) return "A rental can last 14 days at most.";
        return null;
    }

    private string? TakeRentAndDeposit(Rental r, PaymentMethod method, string? cardLast4)
    {
        var total = r.RentAmount + r.DepositAmount;
        var reference = "CASH";
        if (method == PaymentMethod.Card)
        {
            var (ok, refNo) = _gateway.Charge(total, cardLast4);
            if (!ok) return "Card declined. Ask the customer for another payment method.";
            reference = refNo;
        }
        r.Payments.Add(new Payment { Amount = r.RentAmount, Method = method, Type = PaymentType.Rent, Reference = reference, ReceivedById = CurrentEmployeeId });
        r.Payments.Add(new Payment { Amount = r.DepositAmount, Method = method, Type = PaymentType.Deposit, Reference = reference, ReceivedById = CurrentEmployeeId });
        r.IsPaid = true;
        return null;
    }
}
