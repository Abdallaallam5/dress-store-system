using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

[Route("api/customers"), Authorize(Roles = Roles.Staff)]
public class CustomersController : ApiBase
{
    private readonly AppDbContext _db;
    public CustomersController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> GetAll(string? search)
    {
        var q = _db.Customers.AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(c => c.Name.Contains(search) || c.Phone.Contains(search) || (c.Email != null && c.Email.Contains(search)));
        var list = await q.OrderBy(c => c.Name).Take(200)
            .Select(c => new
            {
                c.Id, c.Name, c.Phone, c.Email, c.Address, c.NationalId, c.CreatedAt,
                HasAccount = c.PasswordHash != null,
                Rentals = c.Rentals.Count, Purchases = c.Sales.Count,
                Balance = c.Rentals.Sum(r => r.BalanceDue),
            }).ToListAsync();
        return Ok(list);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var c = await _db.Customers
            .Include(x => x.Rentals).ThenInclude(r => r.Dress)
            .Include(x => x.Sales).ThenInclude(s => s.Items).ThenInclude(i => i.Dress)
            .Include(x => x.Fittings).ThenInclude(f => f.Dress)
            .AsSplitQuery()
            .FirstOrDefaultAsync(x => x.Id == id);
        if (c == null) return NotFound();
        return Ok(new
        {
            c.Id, c.Name, c.Phone, c.Email, c.Address, c.NationalId, c.CreatedAt,
            Rentals = c.Rentals.OrderByDescending(r => r.StartDate).Select(r => new { r.Id, Dress = r.Dress!.Name, r.StartDate, r.EndDate, r.ReturnDate, r.Status, r.RentAmount, r.FineAmount, r.BalanceDue }),
            Sales = c.Sales.OrderByDescending(s => s.SaleDate).Select(s => new { s.Id, s.SaleDate, s.Total, Dresses = s.Items.Select(i => i.Dress!.Name) }),
            Fittings = c.Fittings.OrderByDescending(f => f.DateTime).Select(f => new { f.Id, Dress = f.Dress!.Name, f.DateTime, f.Status }),
        });
    }

    [HttpPost, Authorize(Roles = Roles.Counter)]
    public async Task<IActionResult> Create(CustomerRequest req)
    {
        if (await _db.Customers.AnyAsync(c => c.Phone == req.Phone))
            return Conflict(new { message = "A customer with this phone already exists." });
        if (!string.IsNullOrWhiteSpace(req.Email) && await _db.Users.AnyAsync(u => u.Email == req.Email))
            return Conflict(new { message = "This email is already used." });
        var c = new Customer { Name = req.Name.Trim(), Phone = req.Phone.Trim(), Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim(), Address = req.Address, NationalId = req.NationalId };
        _db.Customers.Add(c);
        await _db.SaveChangesAsync();
        return Ok(new { c.Id, c.Name, c.Phone, c.Email, c.Address, c.NationalId });
    }

    [HttpPut("{id:int}"), Authorize(Roles = Roles.Counter)]
    public async Task<IActionResult> Update(int id, CustomerRequest req)
    {
        var c = await _db.Customers.FindAsync(id);
        if (c == null) return NotFound();
        if (await _db.Customers.AnyAsync(x => x.Phone == req.Phone && x.Id != id))
            return Conflict(new { message = "Another customer has this phone." });
        c.Name = req.Name.Trim(); c.Phone = req.Phone.Trim(); c.Address = req.Address; c.NationalId = req.NationalId;
        if (!string.IsNullOrWhiteSpace(req.Email)) c.Email = req.Email.Trim();
        await _db.SaveChangesAsync();
        return Ok(new { c.Id, c.Name, c.Phone, c.Email, c.Address, c.NationalId });
    }
}
