using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using DressStore.Api.Data;
using DressStore.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace DressStore.Api.Services;

public class StoreSettings
{
    public int StandardRentalDays { get; set; } = 3;
    public decimal ExtraDayPercent { get; set; } = 20;
    public decimal LateFinePerDay { get; set; } = 300;
    public string Currency { get; set; } = "EGP";
}

public static class Roles
{
    public const string Manager = "Manager";
    public const string Cashier = "Cashier";
    public const string Tailor = "Tailor";
    public const string Sales = "Sales";
    public const string Customer = "Customer";

    public const string Staff = "Manager,Cashier,Tailor,Sales";
    public const string Counter = "Manager,Cashier";
    public const string Catalog = "Manager,Sales";
    public const string Workshop = "Manager,Tailor";
}

public class TokenService
{
    private readonly IConfiguration _cfg;
    public TokenService(IConfiguration cfg) => _cfg = cfg;

    public static string RoleOf(User u) => u is Employee e ? e.Role.ToString() : Roles.Customer;

    public string CreateToken(User user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.Name),
            new(ClaimTypes.Role, RoleOf(user)),
        };
        if (user.Email != null) claims.Add(new Claim(ClaimTypes.Email, user.Email));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_cfg["Jwt:Key"]!));
        var token = new JwtSecurityToken(
            issuer: _cfg["Jwt:Issuer"],
            audience: _cfg["Jwt:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddHours(_cfg.GetValue("Jwt:ExpiresHours", 12)),
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

/// <summary>Rental pricing, availability and fine rules in one place.</summary>
public class RentalService
{
    private readonly AppDbContext _db;
    private readonly StoreSettings _s;
    public RentalService(AppDbContext db, IOptions<StoreSettings> s) { _db = db; _s = s.Value; }

    public StoreSettings Settings => _s;

    public static int Days(DateOnly from, DateOnly to) => to.DayNumber - from.DayNumber + 1;

    public decimal RentFor(Dress d, DateOnly from, DateOnly to)
    {
        var extraDays = Math.Max(0, Days(from, to) - _s.StandardRentalDays);
        return d.RentPrice + extraDays * Math.Round(d.RentPrice * _s.ExtraDayPercent / 100m, 2);
    }

    /// <summary>True when no reservation or active rental of the dress overlaps the dates.</summary>
    public async Task<bool> IsFreeAsync(int dressId, DateOnly from, DateOnly to, int? ignoreRentalId = null)
    {
        return !await _db.Rentals.AnyAsync(r => r.DressId == dressId
            && r.Id != (ignoreRentalId ?? 0)
            && (r.Status == RentalStatus.Reserved || r.Status == RentalStatus.Active)
            && r.StartDate <= to && r.EndDate >= from);
    }

    public int LateDays(Rental r, DateOnly returnDate) => Math.Max(0, returnDate.DayNumber - r.EndDate.DayNumber);
    public decimal LateFine(int lateDays) => lateDays * _s.LateFinePerDay;
}

/// <summary>Simulated card gateway. Replace with Paymob / Fawry / Stripe in production.</summary>
public class PaymentGateway
{
    public (bool ok, string reference) Charge(decimal amount, string? cardLast4)
    {
        if (amount <= 0) return (false, "");
        if (cardLast4 == "0000") return (false, "");          // test value that is always declined
        return (true, "GW-" + Guid.NewGuid().ToString("N")[..10].ToUpper());
    }
}
