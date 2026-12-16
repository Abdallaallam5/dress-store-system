using DressStore.Api.Models;
using Microsoft.AspNetCore.Identity;

namespace DressStore.Api.Data;

/// <summary>Creates demo accounts and sample dresses the first time the database is created.</summary>
public static class DbSeeder
{
    public static void Seed(AppDbContext db)
    {
        if (db.Users.Any()) return;

        var hasher = new PasswordHasher<User>();
        Employee Emp(string name, string email, string phone, EmployeeRole role, decimal salary)
        {
            var e = new Employee { Name = name, Email = email, Phone = phone, Role = role, Salary = salary, HireDate = new DateOnly(2025, 1, 1) };
            e.PasswordHash = hasher.HashPassword(e, "Pass@123");
            return e;
        }

        var manager = Emp("Store Manager", "manager@dressstore.com", "01000000001", EmployeeRole.Manager, 15000);
        var cashier = Emp("Mona Cashier", "cashier@dressstore.com", "01000000002", EmployeeRole.Cashier, 7000);
        var tailor = Emp("Hassan Tailor", "tailor@dressstore.com", "01000000003", EmployeeRole.Tailor, 8000);
        var sales = Emp("Sara Sales", "sales@dressstore.com", "01000000004", EmployeeRole.Sales, 6500);
        db.Employees.AddRange(manager, cashier, tailor, sales);

        var customer = new Customer { Name = "Nour Ahmed", Email = "customer@dressstore.com", Phone = "01100000001", Address = "Tanta", NationalId = "29901011600000" };
        customer.PasswordHash = hasher.HashPassword(customer, "Pass@123");
        var walkIn = new Customer { Name = "Salma Ibrahim", Phone = "01100000002", Address = "Cairo" };
        db.Customers.AddRange(customer, walkIn);

        var dresses = new List<Dress>
        {
            new() { Name = "Royal Lace Wedding Gown", Category = "Wedding", Size = "M", Color = "Ivory", SalePrice = 45000, RentPrice = 6000, DepositAmount = 5000, Barcode = "DS-0001", Description = "Long-sleeve lace gown with a cathedral train." },
            new() { Name = "Princess Ball Gown", Category = "Wedding", Size = "S", Color = "White", SalePrice = 38000, RentPrice = 5000, DepositAmount = 4000, Barcode = "DS-0002", Description = "Full tulle skirt with a beaded corset." },
            new() { Name = "Mermaid Satin Gown", Category = "Wedding", Size = "L", Color = "Off-white", SalePrice = 42000, RentPrice = 5500, DepositAmount = 4500, Barcode = "DS-0003" },
            new() { Name = "Blush Engagement Dress", Category = "Engagement", Size = "M", Color = "Blush pink", SalePrice = 18000, RentPrice = 2500, DepositAmount = 2000, Barcode = "DS-0004" },
            new() { Name = "Emerald Velvet Soiree", Category = "Soiree", Size = "S", Color = "Emerald", SalePrice = 12000, RentPrice = 1800, DepositAmount = 1500, Barcode = "DS-0005" },
            new() { Name = "Midnight Sequin Soiree", Category = "Soiree", Size = "M", Color = "Navy", SalePrice = 14000, RentPrice = 2000, DepositAmount = 1500, Barcode = "DS-0006" },
            new() { Name = "Champagne Henna Kaftan", Category = "Henna", Size = "Free", Color = "Champagne", SalePrice = 9000, RentPrice = 1200, DepositAmount = 1000, Barcode = "DS-0007" },
            new() { Name = "Little Flower Girl Dress", Category = "Kids", Size = "6Y", Color = "White", SalePrice = 3500, RentPrice = 600, DepositAmount = 500, Barcode = "DS-0008" },
        };
        db.Dresses.AddRange(dresses);

        var today = DateOnly.FromDateTime(DateTime.Today);
        db.Promotions.Add(new Promotion { Title = "Winter Soiree Week", DiscountPercent = 10, StartDate = today.AddDays(-2), EndDate = today.AddDays(20), Description = "10% off every soiree dress you buy.", CreatedBy = sales });

        db.SaveChanges();

        // One active rental and one future reservation so the dashboard has data.
        db.Rentals.AddRange(
            new Rental { CustomerId = customer.Id, DressId = dresses[3].Id, CashierId = cashier.Id, StartDate = today.AddDays(-5), EndDate = today.AddDays(-2), PickupDate = today.AddDays(-5), RentAmount = 2500, DepositAmount = 2000, IsPaid = true, Status = RentalStatus.Active },
            new Rental { CustomerId = walkIn.Id, DressId = dresses[0].Id, CashierId = cashier.Id, StartDate = today.AddDays(10), EndDate = today.AddDays(12), RentAmount = 6000, DepositAmount = 5000, IsPaid = true, Status = RentalStatus.Reserved });
        dresses[3].Status = DressStatus.Rented;
        db.SaveChanges();

        foreach (var r in db.Rentals.ToList())
        {
            db.Payments.Add(new Payment { RentalId = r.Id, Amount = r.RentAmount, Method = PaymentMethod.Cash, Type = PaymentType.Rent, ReceivedById = cashier.Id, PaidAt = r.CreatedAt });
            db.Payments.Add(new Payment { RentalId = r.Id, Amount = r.DepositAmount, Method = PaymentMethod.Cash, Type = PaymentType.Deposit, ReceivedById = cashier.Id, PaidAt = r.CreatedAt });
        }
        db.FittingAppointments.Add(new FittingAppointment { CustomerId = customer.Id, DressId = dresses[1].Id, DateTime = DateTime.Today.AddDays(2).AddHours(14), Notes = "First fitting" });
        db.SaveChanges();
    }
}
