using BusTicketing.Domain.Entities;
using BusTicketing.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BusTicketing.Infrastructure.Persistence.Configurations;

public class BusConfiguration : IEntityTypeConfiguration<Bus>
{
    public void Configure(EntityTypeBuilder<Bus> builder)
    {
        builder.ToTable("Buses");
        builder.HasKey(b => b.Id);
        builder.Property(b => b.ConcurrencyStamp).IsConcurrencyToken();

        builder.Property(b => b.Number).HasMaxLength(30).IsRequired();
        builder.Property(b => b.RegistrationNumber).HasMaxLength(30).IsRequired();
        builder.Property(b => b.OperatorName).HasMaxLength(150).IsRequired();

        builder.HasIndex(b => b.RegistrationNumber).IsUnique();
        builder.HasIndex(b => b.Number).IsUnique();

        builder.HasOne(b => b.SeatLayout)
            .WithOne()
            .HasForeignKey<SeatLayout>(l => l.BusId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasQueryFilter(b => !b.IsDeleted);
    }
}

public class SeatLayoutConfiguration : IEntityTypeConfiguration<SeatLayout>
{
    public void Configure(EntityTypeBuilder<SeatLayout> builder)
    {
        builder.ToTable("SeatLayouts");
        builder.HasKey(l => l.Id);
        builder.Property(l => l.ConcurrencyStamp).IsConcurrencyToken();

        builder.HasIndex(l => l.BusId).IsUnique();

        builder.Property(l => l.LayoutType).HasDefaultValue(LayoutType.StandardGrid);
        builder.Property(l => l.LayoutConfigJson).HasMaxLength(2000);

        builder.HasMany(l => l.Seats)
            .WithOne()
            .HasForeignKey(s => s.SeatLayoutId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasQueryFilter(l => !l.IsDeleted);
    }
}

public class SeatConfiguration : IEntityTypeConfiguration<Seat>
{
    public void Configure(EntityTypeBuilder<Seat> builder)
    {
        builder.ToTable("Seats");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.ConcurrencyStamp).IsConcurrencyToken();

        builder.Property(s => s.SeatNumber).HasMaxLength(10).IsRequired();
        builder.Property(s => s.RowLabel).HasMaxLength(2).IsRequired();
        builder.Property(s => s.IsDriver).HasDefaultValue(false);

        builder.HasIndex(s => new { s.SeatLayoutId, s.SeatNumber }).IsUnique();

        builder.HasQueryFilter(s => !s.IsDeleted);
    }
}

public class BusTicketTemplateConfiguration : IEntityTypeConfiguration<BusTicketTemplate>
{
    public void Configure(EntityTypeBuilder<BusTicketTemplate> builder)
    {
        builder.ToTable("BusTicketTemplates");
        builder.HasKey(t => t.Id);
        builder.Property(t => t.ConcurrencyStamp).IsConcurrencyToken();

        builder.Property(t => t.FileName).HasMaxLength(200).IsRequired();
        builder.Property(t => t.ContentType).HasMaxLength(50).IsRequired();
        builder.Property(t => t.ImageData).IsRequired();
        builder.Property(t => t.FieldLayoutJson).HasMaxLength(4000);

        // One design per bus.
        builder.HasIndex(t => t.BusId).IsUnique();
        builder.HasOne<Bus>().WithOne().HasForeignKey<BusTicketTemplate>(t => t.BusId).OnDelete(DeleteBehavior.Cascade);

        builder.HasQueryFilter(t => !t.IsDeleted);
    }
}
