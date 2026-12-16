using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

[Route("api/sales"), Authorize(Roles = Roles.Staff)]
public class SalesController : ApiBase
{
    private readonly AppDbContext _db;
    private readonly PaymentGateway _gateway;
    public SalesController(AppDbContext db, PaymentGateway gateway) { _db = db; _gateway = gateway; }

    private IQueryable<Sale> Full => _db.Sales
        .Include(s => s.Customer).Include(s => s.Cashier).Include(s => s.Promotion)
        .Include(s => s.Items).ThenInclude(i => i.Dress)
        .Include(s => s.Payments);

    private static object View(Sale s) => new
    {
        s.Id, s.SaleDate, s.CustomerId, Customer = s.Customer?.Name, CustomerPhone = s.Customer?.Phone,
        Cashier = s.Cashier?.Name, Promotion = s.Promotion?.Title,
        s.Subtotal, s.Discount, s.Total,
        Items = s.Items.Select(i => new { i.DressId, Dress = i.Dress?.Name, Barcode = i.Dress?.Barcode, i.UnitPrice }),
        Payments = s.Payments.Select(p => new { p.Id, p.Amount, p.Method, p.Type, p.Reference, p.PaidAt }),
    };

    [HttpGet]
    public async Task<IActionResult> GetAll(DateOnly? from, DateOnly? to)
    {
        var q = Full.AsQueryable();
        if (from.HasValue) { var f = from.Value.ToDateTime(TimeOnly.MinValue); q = q.Where(s => s.SaleDate >= f); }
        if (to.HasValue) { var t = to.Value.ToDateTime(TimeOnly.MaxValue); q = q.Where(s => s.SaleDate <= t); }
        var list = await q.OrderByDescending(s => s.SaleDate).Take(300).ToListAsync();
        return Ok(list.Select(View));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var s = await Full.FirstOrDefaultAsync(x => x.Id == id);
        return s == null ? NotFound() : Ok(View(s));
    }

    /// <summary>Best promotion running today, used by the POS screen.</summary>
    [HttpGet("active-promotion")]
    public async Task<IActionResult> ActivePromotion()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var p = await _db.Promotions.Where(x => x.StartDate <= today && x.EndDate >= today)
            .OrderByDescending(x => x.DiscountPercent).FirstOrDefaultAsync();
        return Ok(p);
    }

    /// <summary>Point-of-sale checkout (UC-03).</summary>
    [HttpPost, Authorize(Roles = Roles.Counter)]
    public async Task<IActionResult> Create(SaleRequest req)
    {
        var customer = await _db.Customers.FindAsync(req.CustomerId);
        if (customer == null) return BadRequest(new { message = "Customer not found." });
        var ids = req.DressIds.Distinct().ToList();
        var dresses = await _db.Dresses.Where(d => ids.Contains(d.Id)).ToListAsync();
        if (dresses.Count != ids.Count) return BadRequest(new { message = "One of the dresses was not found." });

        var today = DateOnly.FromDateTime(DateTime.Today);
        foreach (var d in dresses)
        {
            if (!d.ForSale) return BadRequest(new { message = $"{d.Name} is not for sale." });
            if (d.Status != DressStatus.Available) return BadRequest(new { message = $"{d.Name} is {d.Status}, it cannot be sold now." });
            // A1: block selling a dress that is promised to a future rental
            var booked = await _db.Rentals.AnyAsync(r => r.DressId == d.Id && (r.Status == RentalStatus.Reserved || r.Status == RentalStatus.Active) && r.EndDate >= today);
            if (booked) return Conflict(new { message = $"{d.Name} has upcoming rentals. Move or cancel them before selling." });
        }

        Promotion? promo = null;
        if (req.PromotionId.HasValue)
        {
            promo = await _db.Promotions.FindAsync(req.PromotionId.Value);
            if (promo == null || promo.StartDate > today || promo.EndDate < today)
                return BadRequest(new { message = "This promotion is not active today." });
        }

        var subtotal = dresses.Sum(d => d.SalePrice);
        var discount = promo == null ? 0 : Math.Round(subtotal * promo.DiscountPercent / 100m, 2);
        var sale = new Sale
        {
            CustomerId = customer.Id, CashierId = CurrentEmployeeId, PromotionId = promo?.Id,
            Subtotal = subtotal, Discount = discount, Total = subtotal - discount,
            Items = dresses.Select(d => new SaleItem { DressId = d.Id, UnitPrice = d.SalePrice }).ToList(),
        };

        var reference = "CASH";
        if (req.Method == PaymentMethod.Card)
        {
            var (ok, refNo) = _gateway.Charge(sale.Total, req.CardLast4);
            if (!ok) return BadRequest(new { message = "Card declined. Ask for cash or another card." });   // A2: nothing saved
            reference = refNo;
        }
        sale.Payments.Add(new Payment { Amount = sale.Total, Method = req.Method, Type = PaymentType.Sale, Reference = reference, ReceivedById = CurrentEmployeeId });
        foreach (var d in dresses) d.Status = DressStatus.Sold;

        _db.Sales.Add(sale);
        await _db.SaveChangesAsync();
        return Ok(View(await Full.FirstAsync(x => x.Id == sale.Id)));
    }
}
