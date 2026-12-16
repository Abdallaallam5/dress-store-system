namespace DressStore.Api.Models;

// ───── Users (TPH: one Users table with a discriminator) ─────
public abstract class User
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Phone { get; set; } = "";
    public string? Email { get; set; }
    public string? PasswordHash { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Customer : User
{
    public string? Address { get; set; }
    public string? NationalId { get; set; }

    public List<Rental> Rentals { get; set; } = new();
    public List<Sale> Sales { get; set; } = new();
    public List<FittingAppointment> Fittings { get; set; } = new();
}

public enum EmployeeRole { Manager, Cashier, Tailor, Sales }

public class Employee : User
{
    public EmployeeRole Role { get; set; }
    public decimal Salary { get; set; }
    public DateOnly HireDate { get; set; }
    public bool IsActive { get; set; } = true;
}

// ───── Catalog ─────
public enum DressStatus { Available, Rented, InRepair, Sold, Retired }

public class Dress
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";   // Wedding, Engagement, Soiree, Kids ...
    public string Size { get; set; } = "";
    public string Color { get; set; } = "";
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public string Barcode { get; set; } = "";
    public decimal SalePrice { get; set; }
    public decimal RentPrice { get; set; }       // covers StandardRentalDays
    public decimal DepositAmount { get; set; }
    public bool ForSale { get; set; } = true;
    public bool ForRent { get; set; } = true;
    public DressStatus Status { get; set; } = DressStatus.Available;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ───── Rentals ─────
public enum RentalStatus { Reserved, Active, Returned, Cancelled }

public class Rental
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public Customer? Customer { get; set; }
    public int DressId { get; set; }
    public Dress? Dress { get; set; }
    public int? CashierId { get; set; }
    public Employee? Cashier { get; set; }

    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public DateOnly? PickupDate { get; set; }
    public DateOnly? ReturnDate { get; set; }

    public decimal RentAmount { get; set; }
    public decimal DepositAmount { get; set; }
    public decimal FineAmount { get; set; }
    public decimal RefundAmount { get; set; }
    public decimal BalanceDue { get; set; }
    public bool IsPaid { get; set; }
    public bool BookedOnline { get; set; }
    public RentalStatus Status { get; set; } = RentalStatus.Reserved;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Inspection? Inspection { get; set; }
    public List<Payment> Payments { get; set; } = new();
}

public enum DressCondition { Good, MinorDamage, MajorDamage }

public class Inspection
{
    public int Id { get; set; }
    public int RentalId { get; set; }
    public Rental? Rental { get; set; }
    public int? TailorId { get; set; }
    public Employee? Tailor { get; set; }
    public DateTime InspectedAt { get; set; } = DateTime.UtcNow;
    public DressCondition Condition { get; set; }
    public string? Notes { get; set; }
    public int LateDays { get; set; }
    public decimal LateFine { get; set; }
    public decimal DamageCost { get; set; }
}

// ───── Sales ─────
public class Sale
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public Customer? Customer { get; set; }
    public int? CashierId { get; set; }
    public Employee? Cashier { get; set; }
    public int? PromotionId { get; set; }
    public Promotion? Promotion { get; set; }
    public DateTime SaleDate { get; set; } = DateTime.UtcNow;
    public decimal Subtotal { get; set; }
    public decimal Discount { get; set; }
    public decimal Total { get; set; }

    public List<SaleItem> Items { get; set; } = new();
    public List<Payment> Payments { get; set; } = new();
}

public class SaleItem
{
    public int SaleId { get; set; }
    public Sale? Sale { get; set; }
    public int DressId { get; set; }
    public Dress? Dress { get; set; }
    public decimal UnitPrice { get; set; }
}

// ───── Payments ─────
public enum PaymentMethod { Cash, Card }
public enum PaymentType { Rent, Deposit, Sale, Fine, Refund, Alteration }

public class Payment
{
    public int Id { get; set; }
    public int? RentalId { get; set; }
    public Rental? Rental { get; set; }
    public int? SaleId { get; set; }
    public Sale? Sale { get; set; }
    public decimal Amount { get; set; }
    public PaymentMethod Method { get; set; }
    public PaymentType Type { get; set; }
    public string? Reference { get; set; }
    public int? ReceivedById { get; set; }
    public DateTime PaidAt { get; set; } = DateTime.UtcNow;
}

// ───── Fittings & alterations ─────
public enum AppointmentStatus { Booked, Done, Cancelled, NoShow }

public class FittingAppointment
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public Customer? Customer { get; set; }
    public int DressId { get; set; }
    public Dress? Dress { get; set; }
    public DateTime DateTime { get; set; }
    public string? Notes { get; set; }
    public AppointmentStatus Status { get; set; } = AppointmentStatus.Booked;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<Alteration> Alterations { get; set; } = new();
}

public enum AlterationStatus { Pending, InProgress, Done, Cancelled }

public class Alteration
{
    public int Id { get; set; }
    public int? AppointmentId { get; set; }
    public FittingAppointment? Appointment { get; set; }
    public int DressId { get; set; }
    public Dress? Dress { get; set; }
    public int? TailorId { get; set; }
    public Employee? Tailor { get; set; }
    public int? RentalId { get; set; }          // set when the job is a repair after a return
    public string Description { get; set; } = "";
    public decimal Cost { get; set; }
    public DateOnly DueDate { get; set; }
    public AlterationStatus Status { get; set; } = AlterationStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
}

// ───── Marketing ─────
public class Promotion
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public decimal DiscountPercent { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public int? CreatedById { get; set; }
    public Employee? CreatedBy { get; set; }
}
