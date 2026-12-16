using System.Security.Claims;
using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

[ApiController]
public abstract class ApiBase : ControllerBase
{
    protected int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    protected string CurrentRole => User.FindFirstValue(ClaimTypes.Role) ?? "";
    protected bool IsCustomer => CurrentRole == Roles.Customer;
    protected int? CurrentEmployeeId => IsCustomer ? null : CurrentUserId;
}

[Route("api/auth")]
public class AuthController : ApiBase
{
    private readonly AppDbContext _db;
    private readonly TokenService _tokens;
    private readonly PasswordHasher<User> _hasher = new();

    public AuthController(AppDbContext db, TokenService tokens) { _db = db; _tokens = tokens; }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest req)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == req.Email);
        if (user?.PasswordHash == null || _hasher.VerifyHashedPassword(user, user.PasswordHash, req.Password) == PasswordVerificationResult.Failed)
            return Unauthorized(new { message = "Wrong email or password." });
        if (user is Employee { IsActive: false })
            return Unauthorized(new { message = "This account is deactivated." });

        return new AuthResponse(_tokens.CreateToken(user), user.Id, user.Name, TokenService.RoleOf(user), user.Email);
    }

    /// <summary>Customers create their own online account.</summary>
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest req)
    {
        if (await _db.Users.AnyAsync(u => u.Email == req.Email))
            return Conflict(new { message = "This email is already registered." });

        // A walk-in customer that the cashier already created with this phone gets an online account.
        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Phone == req.Phone && c.PasswordHash == null);
        if (customer == null)
        {
            customer = new Customer { Phone = req.Phone };
            _db.Customers.Add(customer);
        }
        customer.Name = req.Name;
        customer.Email = req.Email;
        customer.Address = req.Address ?? customer.Address;
        customer.PasswordHash = _hasher.HashPassword(customer, req.Password);
        await _db.SaveChangesAsync();

        return new AuthResponse(_tokens.CreateToken(customer), customer.Id, customer.Name, Roles.Customer, customer.Email);
    }

    [Authorize, HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        if (user == null) return NotFound();
        return Ok(new { user.Id, user.Name, user.Email, user.Phone, Role = TokenService.RoleOf(user) });
    }
}
