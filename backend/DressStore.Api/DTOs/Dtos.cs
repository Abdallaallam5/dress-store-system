using System.ComponentModel.DataAnnotations;
using DressStore.Api.Models;

namespace DressStore.Api.DTOs;

// Auth
public record LoginRequest([Required] string Email, [Required] string Password);
public record RegisterRequest([Required, MaxLength(100)] string Name, [Required, EmailAddress] string Email,
    [Required, MaxLength(20)] string Phone, [Required, MinLength(6)] string Password, string? Address);
public record AuthResponse(string Token, int Id, string Name, string Role, string? Email);

// Dresses
public record DressRequest(
    [Required, MaxLength(100)] string Name, [Required] string Category, [Required] string Size, [Required] string Color,
    string? Description, string? ImageUrl, string? Barcode,
    [Range(0, 10_000_000)] decimal SalePrice, [Range(0, 10_000_000)] decimal RentPrice, [Range(0, 10_000_000)] decimal DepositAmount,
    bool ForSale, bool ForRent, DressStatus? Status);

// Customers
public record CustomerRequest([Required, MaxLength(100)] string Name, [Required, MaxLength(20)] string Phone,
    string? Email, string? Address, string? NationalId);

// Employees
public record EmployeeRequest([Required, MaxLength(100)] string Name, [Required, EmailAddress] string Email, [Required] string Phone,
    EmployeeRole Role, decimal Salary, DateOnly HireDate, string? Password, bool IsActive = true);

// Rentals
public record RentalQuoteRequest(int DressId, DateOnly StartDate, DateOnly EndDate);
public record RentalCreateRequest(int CustomerId, int DressId, DateOnly StartDate, DateOnly EndDate,
    PaymentMethod? PaymentMethod, string? CardLast4);
public record OnlineReservationRequest(int DressId, DateOnly StartDate, DateOnly EndDate);
public record PayRequest(PaymentMethod Method, string? CardLast4);
public record ReturnRequest(DressCondition Condition, decimal DamageCost, string? Notes, int? TailorId,
    PaymentMethod? BalanceMethod, string? CardLast4);

// Sales
public record SaleRequest(int CustomerId, [MinLength(1)] List<int> DressIds, PaymentMethod Method, string? CardLast4, int? PromotionId);

// Fittings & alterations
public record FittingRequest(int? CustomerId, int DressId, DateTime DateTime, string? Notes);
public record StatusRequest<T>(T Status) where T : struct, Enum;
public record AlterationRequest(int DressId, int? AppointmentId, int? TailorId, [Required] string Description, decimal Cost, DateOnly DueDate);

// Promotions
public record PromotionRequest([Required, MaxLength(100)] string Title, string? Description,
    [Range(0, 90)] decimal DiscountPercent, DateOnly StartDate, DateOnly EndDate);
