using DressStore.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<Dress> Dresses => Set<Dress>();
    public DbSet<Rental> Rentals => Set<Rental>();
    public DbSet<Inspection> Inspections => Set<Inspection>();
    public DbSet<Sale> Sales => Set<Sale>();
    public DbSet<SaleItem> SaleItems => Set<SaleItem>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<FittingAppointment> FittingAppointments => Set<FittingAppointment>();
    public DbSet<Alteration> Alterations => Set<Alteration>();
    public DbSet<Promotion> Promotions => Set<Promotion>();

    protected override void ConfigureConventions(ModelConfigurationBuilder b)
    {
        b.Properties<decimal>().HavePrecision(18, 2);
        b.Properties<EmployeeRole>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<DressStatus>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<RentalStatus>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<DressCondition>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<PaymentMethod>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<PaymentType>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<AppointmentStatus>().HaveConversion<string>().HaveMaxLength(20);
        b.Properties<AlterationStatus>().HaveConversion<string>().HaveMaxLength(20);
    }

    protected override void OnModelCreating(ModelBuilder mb)
    {
        mb.Entity<User>(e =>
        {
            e.ToTable("Users");
            e.HasDiscriminator<string>("UserType")
                .HasValue<Customer>("Customer")
                .HasValue<Employee>("Employee");
            e.Property(u => u.Name).HasMaxLength(100).IsRequired();
            e.Property(u => u.Phone).HasMaxLength(20);
            e.Property(u => u.Email).HasMaxLength(100);
            e.HasIndex(u => u.Email).IsUnique().HasFilter("[Email] IS NOT NULL");
            e.HasIndex(u => u.Phone);
        });

        mb.Entity<Dress>(e =>
        {
            e.Property(d => d.Name).HasMaxLength(100).IsRequired();
            e.Property(d => d.Category).HasMaxLength(50);
            e.Property(d => d.Size).HasMaxLength(10);
            e.Property(d => d.Color).HasMaxLength(30);
            e.Property(d => d.Barcode).HasMaxLength(40);
            e.HasIndex(d => d.Barcode).IsUnique();
        });

        mb.Entity<Rental>(e =>
        {
            e.HasOne(r => r.Customer).WithMany(c => c.Rentals).HasForeignKey(r => r.CustomerId);
            e.HasOne(r => r.Cashier).WithMany().HasForeignKey(r => r.CashierId);
            e.HasOne(r => r.Dress).WithMany().HasForeignKey(r => r.DressId);
            e.HasOne(r => r.Inspection).WithOne(i => i.Rental).HasForeignKey<Inspection>(i => i.RentalId);
            e.HasIndex(r => new { r.DressId, r.StartDate, r.EndDate });
        });

        mb.Entity<Sale>(e =>
        {
            e.HasOne(s => s.Customer).WithMany(c => c.Sales).HasForeignKey(s => s.CustomerId);
            e.HasOne(s => s.Cashier).WithMany().HasForeignKey(s => s.CashierId);
        });

        mb.Entity<SaleItem>(e =>
        {
            e.HasKey(i => new { i.SaleId, i.DressId });
            e.HasOne(i => i.Sale).WithMany(s => s.Items).HasForeignKey(i => i.SaleId);
        });

        mb.Entity<FittingAppointment>(e =>
        {
            e.HasOne(f => f.Customer).WithMany(c => c.Fittings).HasForeignKey(f => f.CustomerId);
        });

        mb.Entity<Alteration>(e =>
        {
            e.HasOne(a => a.Appointment).WithMany(f => f.Alterations).HasForeignKey(a => a.AppointmentId);
            e.Property(a => a.Description).HasMaxLength(300);
        });

        mb.Entity<Promotion>(e => e.Property(p => p.Title).HasMaxLength(100));

        // SQL Server does not allow several cascade paths to the same table,
        // and business records (payments, rentals) must never disappear with a parent.
        foreach (var fk in mb.Model.GetEntityTypes().SelectMany(t => t.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;
    }
}
