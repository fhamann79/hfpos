using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Enums;

namespace Pos.Backend.Api.Infrastructure.Data;

public class PosDbContext : DbContext
{
    public PosDbContext(DbContextOptions<PosDbContext> options)
        : base(options)
    {
    }

    public DbSet<User> Users { get; set; }
    public DbSet<PasswordRecoveryChallenge> PasswordRecoveryChallenges { get; set; }
    public DbSet<PasswordSecurityAudit> PasswordSecurityAudits { get; set; }
    public DbSet<PlatformUser> PlatformUsers { get; set; }
    public DbSet<PlatformTenantEvent> PlatformTenantEvents { get; set; }
    public DbSet<PrivacyTenant> PrivacyTenants => Set<PrivacyTenant>();
    public DbSet<PrivacyRepresentation> PrivacyRepresentations => Set<PrivacyRepresentation>();
    public DbSet<PrivacyLegalRelease> PrivacyLegalReleases => Set<PrivacyLegalRelease>();
    public DbSet<PrivacyLegalEvidence> PrivacyLegalEvidence => Set<PrivacyLegalEvidence>();
    public DbSet<PrivacyNoticeDraft> PrivacyNoticeDrafts => Set<PrivacyNoticeDraft>();
    public DbSet<PrivacyNotice> PrivacyNotices => Set<PrivacyNotice>();
    public DbSet<PrivacyNoticeReceipt> PrivacyNoticeReceipts => Set<PrivacyNoticeReceipt>();
    public DbSet<InternalNotificationRead> InternalNotificationReads => Set<InternalNotificationRead>();
    public DbSet<Role> Roles { get; set; }
    public DbSet<Permission> Permissions { get; set; }
    public DbSet<RolePermission> RolePermissions { get; set; }
    public DbSet<Company> Companies { get; set; }
    public DbSet<PosFavoriteList> PosFavoriteLists { get; set; }
    public DbSet<CompanyFiscalProfile> CompanyFiscalProfiles { get; set; }
    public DbSet<ProductFiscalClassification> ProductFiscalClassifications { get; set; }
    public DbSet<CompanyBranding> CompanyBrandings { get; set; }
    public DbSet<CompanyEmailSettings> CompanyEmailSettings { get; set; }
    public DbSet<CompanySriSettings> CompanySriSettings { get; set; }
    public DbSet<CompanySriCertificate> CompanySriCertificates { get; set; }
    public DbSet<Establishment> Establishments { get; set; }
    public DbSet<EmissionPoint> EmissionPoints { get; set; }
    public DbSet<Category> Categories { get; set; }
    public DbSet<Product> Products { get; set; }
    public DbSet<Customer> Customers { get; set; }
    public DbSet<Supplier> Suppliers { get; set; }
    public DbSet<PurchaseReceipt> PurchaseReceipts { get; set; }
    public DbSet<PurchaseReceiptItem> PurchaseReceiptItems { get; set; }
    public DbSet<ProductCostEvent> ProductCostEvents { get; set; }
    public DbSet<ProductStock> ProductStocks { get; set; }
    public DbSet<InventoryMovement> InventoryMovements { get; set; }
    public DbSet<InitialDataBatch> InitialDataBatches { get; set; }
    public DbSet<InventoryTransfer> InventoryTransfers { get; set; }
    public DbSet<InventoryTransferItem> InventoryTransferItems { get; set; }
    public DbSet<DocumentSequence> DocumentSequences { get; set; }
    public DbSet<DocumentSequenceAudit> DocumentSequenceAudits { get; set; }
    public DbSet<CashSession> CashSessions { get; set; }
    public DbSet<CashMovement> CashMovements { get; set; }
    public DbSet<PaymentSettlement> PaymentSettlements { get; set; }
    public DbSet<Sale> Sales { get; set; }
    public DbSet<SaleItem> SaleItems { get; set; }
    public DbSet<CreditNote> CreditNotes { get; set; }
    public DbSet<CreditNoteRefund> CreditNoteRefunds { get; set; }
    public DbSet<CreditNoteItem> CreditNoteItems { get; set; }
    public DbSet<SriSubmissionAttempt> SriSubmissionAttempts { get; set; }
    public DbSet<SaleInvoiceEmailDelivery> SaleInvoiceEmailDeliveries { get; set; }
    public DbSet<ElectronicIssuingJob> ElectronicIssuingJobs { get; set; }
    public DbSet<FiscalDelegation> FiscalDelegations { get; set; }
    public DbSet<FiscalDelegationAudit> FiscalDelegationAudits { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        PrivacyModel.Configure(modelBuilder);

        modelBuilder.Entity<PosFavoriteList>(entity =>
        {
            entity.HasKey(list => list.CompanyId);
            entity.Property(list => list.CompanyId).ValueGeneratedNever();
            entity.Property(list => list.Revision).IsConcurrencyToken();
            entity.HasOne<Company>().WithOne()
                .HasForeignKey<PosFavoriteList>(list => list.CompanyId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CompanyFiscalProfile>(e =>
        {
            e.HasAlternateKey(p => new { p.CompanyId, p.Id });
            e.HasIndex(p => new { p.CompanyId, p.Revision }).IsUnique();
            e.HasIndex(p => new { p.CompanyId, p.EffectiveFrom, p.Revision }).IsUnique();
            e.Property(p => p.Reason).HasMaxLength(500).IsRequired();
            e.Property(p => p.EvidenceReference).HasMaxLength(500).IsRequired();
            e.Property(p => p.SpecialTaxpayerResolution).HasMaxLength(13);
            e.Property(p => p.WithholdingAgentResolution).HasMaxLength(8);
            e.HasOne<Company>().WithMany().HasForeignKey(p => p.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(p => new { p.CompanyId, p.DeclaredByUserId })
                .HasPrincipalKey(u => new { u.CompanyId, u.Id }).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_CompanyFiscalProfiles_Declaration",
                "\"Revision\" > 0 AND \"Confirmed\" AND \"Regime\" BETWEEN 0 AND 2 AND \"TaxpayerKind\" BETWEEN 0 AND 1 AND (\"EffectiveUntil\" IS NULL OR \"EffectiveUntil\" > \"EffectiveFrom\")"));
        });
        modelBuilder.Entity<ProductFiscalClassification>(e =>
        {
            e.HasIndex(p => new { p.CompanyId, p.ProductId, p.Revision }).IsUnique();
            e.Property(p => p.LegalReference).HasMaxLength(500).IsRequired();
            e.Property(p => p.EvidenceReference).HasMaxLength(500).IsRequired();
            e.Property(p => p.SriMaterialCode).HasMaxLength(25);
            e.HasOne<Company>().WithMany().HasForeignKey(p => p.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Product>().WithMany().HasForeignKey(p => new { p.CompanyId, p.ProductId })
                .HasPrincipalKey(p => new { p.CompanyId, p.Id }).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(p => new { p.CompanyId, p.DeclaredByUserId })
                .HasPrincipalKey(u => new { u.CompanyId, u.Id }).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<Sale>().HasOne<CompanyFiscalProfile>().WithMany()
            .HasForeignKey(s => new { s.CompanyId, s.FiscalProfileId })
            .HasPrincipalKey(p => new { p.CompanyId, p.Id }).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<CreditNote>().HasOne<CompanyFiscalProfile>().WithMany()
            .HasForeignKey(s => new { s.CompanyId, s.FiscalProfileId })
            .HasPrincipalKey(p => new { p.CompanyId, p.Id }).OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<PasswordRecoveryChallenge>(e =>
        {
            e.Property(c => c.TokenHash).IsRequired();
            e.Property(c => c.PasswordFingerprint).IsRequired();
            e.Property(c => c.Reason).HasMaxLength(500);
            e.Property(c => c.DeliveryReference).HasMaxLength(500);
            e.HasIndex(c => new { c.CompanyId, c.UserId, c.CreatedAt });
            e.HasIndex(c => new { c.PlatformUserId, c.CreatedAt });
            e.HasOne<Company>().WithMany().HasForeignKey(c => c.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PlatformUser>().WithMany().HasForeignKey(c => c.PlatformUserId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_PasswordRecoveryChallenges_Scope", "(\"IsPlatform\" AND \"CompanyId\" IS NULL AND \"UserId\" IS NULL AND \"PlatformUserId\" IS NOT NULL AND \"RoleId\" IS NULL AND \"RoleVersion\" IS NULL AND \"EstablishmentId\" IS NULL AND \"EmissionPointId\" IS NULL) OR (NOT \"IsPlatform\" AND \"CompanyId\" IS NOT NULL AND \"UserId\" IS NOT NULL AND \"PlatformUserId\" IS NULL AND \"RoleId\" IS NOT NULL AND \"RoleVersion\" IS NOT NULL AND \"EstablishmentId\" IS NOT NULL AND \"EmissionPointId\" IS NOT NULL)");
                t.HasCheckConstraint("CK_PasswordRecoveryChallenges_Bounds", "octet_length(\"TokenHash\") = 32 AND octet_length(\"PasswordFingerprint\") = 32 AND \"SessionVersion\" > 0 AND \"AttemptCount\" >= 0 AND \"ExpiresAt\" > \"CreatedAt\" AND length(trim(\"Reason\")) > 0 AND length(trim(\"DeliveryReference\")) > 0 AND NOT (\"ConsumedAt\" IS NOT NULL AND \"RevokedAt\" IS NOT NULL)");
            });
        });
        modelBuilder.Entity<PasswordSecurityAudit>(e =>
        {
            e.Property(a => a.Event).HasMaxLength(30);
            e.Property(a => a.Reason).HasMaxLength(500);
            e.Property(a => a.DeliveryReference).HasMaxLength(500);
            e.HasIndex(a => new { a.CompanyId, a.CreatedAt });
            e.ToTable(t => t.HasCheckConstraint("CK_PasswordSecurityAudits_Scope", "NOT \"IsPlatform\" OR \"CompanyId\" IS NULL"));
        });

        modelBuilder.Entity<ElectronicIssuingJob>(entity =>
        {
            entity.Property(j => j.SafeError).HasMaxLength(100);
            entity.Property(j => j.AccessKey).HasMaxLength(49).IsRequired();
            entity.Property(j => j.DraftHash).HasMaxLength(64).IsRequired();
            entity.HasIndex(j => j.SaleId).IsUnique();
            entity.HasIndex(j => new { j.AutomaticRequested, j.State, j.NextAttemptAt, j.Id });
            entity.HasIndex(j => new { j.CompanyId, j.EstablishmentId, j.EmissionPointId });
            entity.HasOne(j => j.Sale).WithOne().HasForeignKey<ElectronicIssuingJob>(j => j.SaleId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<Company>().WithMany().HasForeignKey(j => j.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(j => j.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<Establishment>().WithMany().HasForeignKey(j => j.EstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<EmissionPoint>().WithMany().HasForeignKey(j => j.EmissionPointId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<FiscalDelegation>().WithMany().HasForeignKey(j => j.FiscalDelegationId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable(t => t.HasCheckConstraint("CK_ElectronicIssuingJobs_Bounds",
                "\"AttemptCount\" >= 0 AND \"Fence\" >= 0 AND \"DocumentType\" = 1 AND \"State\" BETWEEN 0 AND 6"));
        });
        modelBuilder.Entity<SriSubmissionAttempt>().HasOne<FiscalDelegation>().WithMany()
            .HasForeignKey(a => a.FiscalDelegationId).OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<FiscalDelegation>(entity =>
        {
            entity.HasIndex(d => new { d.CompanyId, d.Revision }).IsUnique();
            entity.HasIndex(d => d.CompanyId).IsUnique().HasFilter("\"DisabledAt\" IS NULL");
            entity.HasOne<Company>().WithMany().HasForeignKey(d => d.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(d => d.EnabledByUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(d => d.DisabledByUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<PlatformUser>().WithMany().HasForeignKey(d => d.DisabledByPlatformUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<Establishment>().WithMany().HasForeignKey(d => d.AuthorizerEstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<EmissionPoint>().WithMany().HasForeignKey(d => d.AuthorizerEmissionPointId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<FiscalDelegationAudit>(entity =>
        {
            entity.HasIndex(d => new { d.CompanyId, d.Revision }).IsUnique();
            entity.HasOne<Company>().WithMany().HasForeignKey(d => d.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<PlatformUser>().WithMany().HasForeignKey(d => d.PlatformUserId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable(t => t.HasCheckConstraint("CK_FiscalDelegationAudits_Actor",
                "(\"UserId\" IS NOT NULL) <> (\"PlatformUserId\" IS NOT NULL)"));
        });

        modelBuilder.Entity<InitialDataBatch>(entity =>
        {
            entity.Property(b => b.Kind).IsRequired().HasMaxLength(30);
            entity.Property(b => b.PayloadHash).IsRequired().HasMaxLength(64);
            entity.Property(b => b.ResultJson).IsRequired();
            entity.HasIndex(b => new { b.CompanyId, b.RequestId }).IsUnique();
            entity.HasIndex(b => new { b.CompanyId, b.CreatedAt, b.Id });
            entity.HasOne<Company>().WithMany().HasForeignKey(b => b.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(b => b.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<Establishment>().WithMany().HasForeignKey(b => b.EstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<EmissionPoint>().WithMany().HasForeignKey(b => b.EmissionPointId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PlatformUser>(entity =>
        {
            entity.Property(u => u.Username).IsRequired().HasMaxLength(100);
            entity.Property(u => u.Email).IsRequired().HasMaxLength(320);
            entity.Property(u => u.PasswordHash).IsRequired();
            entity.Property(u => u.SessionVersion).HasDefaultValue(1L);
            entity.HasIndex(u => u.Username).IsUnique();
            entity.HasIndex(u => u.Email).IsUnique();
            entity.ToTable(t => t.HasCheckConstraint("CK_PlatformUsers_SessionVersion", "\"SessionVersion\" > 0"));
        });
        modelBuilder.Entity<PlatformTenantEvent>(entity =>
        {
            entity.Property(e => e.EventType).HasConversion<string>().HasMaxLength(30);
            entity.Property(e => e.Reason).HasMaxLength(500);
            entity.HasIndex(e => e.RequestId).IsUnique().HasFilter("\"RequestId\" IS NOT NULL");
            entity.HasIndex(e => new { e.CompanyId, e.CreatedAt, e.Id });
            entity.HasOne(e => e.Company).WithMany().HasForeignKey(e => e.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.PlatformUser).WithMany().HasForeignKey(e => e.PlatformUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.InitialAdminUser).WithMany().HasForeignKey(e => e.InitialAdminUserId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable(t => t.HasCheckConstraint("CK_PlatformTenantEvents_Type",
                "(\"EventType\" = 'Provisioned' AND \"RequestId\" IS NOT NULL AND \"InitialAdminUserId\" IS NOT NULL AND \"ProvisioningSnapshot\" IS NOT NULL) OR (\"EventType\" IN ('Suspended', 'Reactivated', 'Activated', 'InitialAdminCredentialReissued') AND \"RequestId\" IS NULL AND \"InitialAdminUserId\" IS NULL AND \"ProvisioningSnapshot\" IS NULL AND \"Reason\" IS NOT NULL AND length(trim(\"Reason\")) > 0)"));
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.Property(r => r.AuthorizationVersion).HasDefaultValue(1L);
            entity.ToTable(table => table.HasCheckConstraint(
                "CK_Roles_AuthorizationVersion_Positive", "\"AuthorizationVersion\" > 0"));
            entity.HasIndex(r => r.CompanyId);
            entity.HasIndex(r => new { r.CompanyId, r.Code }).IsUnique();
            entity.HasAlternateKey(r => new { r.CompanyId, r.Id });
            entity.HasOne(r => r.Company).WithMany()
                .HasForeignKey(r => r.CompanyId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(u => u.Username).IsUnique();
            entity.HasIndex(u => u.Email).IsUnique();
            entity.Property(u => u.SessionVersion).HasDefaultValue(1L);
            entity.ToTable(table => table.HasCheckConstraint(
                "CK_Users_SessionVersion_Positive", "\"SessionVersion\" > 0"));
            entity.HasOne(u => u.Company).WithMany()
                .HasForeignKey(u => u.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(u => u.Establishment).WithMany()
                .HasForeignKey(u => u.EstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(u => u.EmissionPoint).WithMany()
                .HasForeignKey(u => u.EmissionPointId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(u => u.Role).WithMany()
                .HasForeignKey(u => new { u.CompanyId, u.RoleId })
                .HasPrincipalKey(r => new { r.CompanyId, r.Id })
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Permission>(entity =>
        {
            entity.HasIndex(p => p.Code).IsUnique();
        });

        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.HasKey(rp => new { rp.RoleId, rp.PermissionId });
            entity.HasIndex(rp => new { rp.RoleId, rp.PermissionId }).IsUnique();
            entity.HasOne(rp => rp.Role)
                .WithMany(r => r.RolePermissions)
                .HasForeignKey(rp => rp.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(rp => rp.Permission)
                .WithMany(p => p.RolePermissions)
                .HasForeignKey(rp => rp.PermissionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Company>(entity =>
        {
            entity.HasIndex(c => c.Ruc).IsUnique();
            entity.Property(c => c.TradeName)
                .HasMaxLength(150);

            entity.Property(c => c.MatrixAddress)
                .HasMaxLength(250);

            entity.Property(c => c.Email)
                .HasMaxLength(150);

            entity.Property(c => c.Phone)
                .HasMaxLength(30);

            entity.Property(c => c.TimeZoneId)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.Property(c => c.SpecialTaxpayerNumber)
                .HasMaxLength(50);

            entity.Property(c => c.TaxpayerRegime)
                .HasMaxLength(80);
        });

        modelBuilder.Entity<CompanyBranding>(entity =>
        {
            entity.Property(b => b.LogoBytes)
                .HasColumnType("bytea");

            entity.Property(b => b.LogoContentType)
                .HasMaxLength(100);

            entity.Property(b => b.LogoFileName)
                .HasMaxLength(255);

            entity.Property(b => b.PrimaryColor)
                .HasMaxLength(20);

            entity.Property(b => b.DocumentFooterText)
                .HasMaxLength(500);

            entity.HasIndex(b => b.CompanyId)
                .IsUnique();

            entity.HasOne(b => b.Company)
                .WithOne(c => c.Branding)
                .HasForeignKey<CompanyBranding>(b => b.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(b => b.UpdatedByUser)
                .WithMany()
                .HasForeignKey(b => b.UpdatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CompanyEmailSettings>(entity =>
        {
            entity.Property(s => s.SmtpHost)
                .HasMaxLength(255);

            entity.Property(s => s.EncryptionMode)
                .IsRequired()
                .HasMaxLength(30)
                .HasDefaultValue("StartTls");

            entity.Property(s => s.SmtpUsername)
                .HasMaxLength(255);

            entity.Property(s => s.SmtpPasswordProtected)
                .HasColumnType("text");

            entity.Property(s => s.FromEmail)
                .HasMaxLength(320);

            entity.Property(s => s.FromDisplayName)
                .HasMaxLength(150);

            entity.Property(s => s.ReplyToEmail)
                .HasMaxLength(320);

            entity.Property(s => s.LastTestMessage)
                .HasMaxLength(500);

            entity.HasIndex(s => s.CompanyId)
                .IsUnique();

            entity.HasOne(s => s.Company)
                .WithOne(c => c.EmailSettings)
                .HasForeignKey<CompanyEmailSettings>(s => s.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.UpdatedByUser)
                .WithMany()
                .HasForeignKey(s => s.UpdatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CompanySriSettings>(entity =>
        {
            entity.HasIndex(s => s.CompanyId)
                .IsUnique();

            entity.HasOne(s => s.Company)
                .WithMany()
                .HasForeignKey(s => s.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.LastUpdatedByUser)
                .WithMany()
                .HasForeignKey(s => s.LastUpdatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CompanySriCertificate>(entity =>
        {
            entity.Property(c => c.FileName)
                .IsRequired()
                .HasMaxLength(255);

            entity.Property(c => c.ContentType)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(c => c.EncryptedCertificateBytes)
                .IsRequired()
                .HasColumnType("bytea");

            entity.Property(c => c.EncryptedPassword)
                .IsRequired()
                .HasColumnType("bytea");

            entity.Property(c => c.Thumbprint)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(c => c.Subject)
                .IsRequired()
                .HasMaxLength(500);

            entity.Property(c => c.Issuer)
                .IsRequired()
                .HasMaxLength(500);

            entity.Property(c => c.SerialNumber)
                .IsRequired()
                .HasMaxLength(100);

            entity.HasIndex(c => c.CompanyId)
                .IsUnique()
                .HasFilter(@"""IsActive"" = true");

            entity.HasIndex(c => new { c.CompanyId, c.IsActive });

            entity.HasOne(c => c.Company)
                .WithMany()
                .HasForeignKey(c => c.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.UploadedByUser)
                .WithMany()
                .HasForeignKey(c => c.UploadedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.DeactivatedByUser)
                .WithMany()
                .HasForeignKey(c => c.DeactivatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });


        modelBuilder.Entity<Establishment>(entity =>
        {
            entity.HasOne(e => e.Company).WithMany(c => c.Establishments)
                .HasForeignKey(e => e.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(e => new { e.CompanyId, e.Code }).IsUnique();
        });

        modelBuilder.Entity<EmissionPoint>(entity =>
        {
            entity.HasOne(ep => ep.Establishment).WithMany(e => e.EmissionPoints)
                .HasForeignKey(ep => ep.EstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(ep => new { ep.EstablishmentId, ep.Code }).IsUnique();
        });
        modelBuilder.Entity<Category>(entity =>
        {
            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(150);

            entity.HasOne(c => c.Company)
                .WithMany()
                .HasForeignKey(c => c.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(c => new { c.CompanyId, c.Name }).IsUnique();
        });

        modelBuilder.Entity<Customer>(entity =>
        {
            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(c => c.Identification)
                .HasMaxLength(50);

            entity.Property(c => c.IdentificationType)
                .HasMaxLength(2);

            entity.Property(c => c.Phone)
                .HasMaxLength(30);

            entity.Property(c => c.Email)
                .HasMaxLength(320);

            entity.Property(c => c.Address)
                .HasMaxLength(300);

            entity.Property(c => c.Notes)
                .HasMaxLength(500);

            entity.HasOne(c => c.Company)
                .WithMany()
                .HasForeignKey(c => c.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(c => c.CompanyId);
            entity.HasIndex(c => new { c.CompanyId, c.Name });
            entity.HasIndex(c => new { c.CompanyId, c.Identification });
        });

        modelBuilder.Entity<Supplier>(entity =>
        {
            entity.Property(s => s.Name)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(s => s.Identification)
                .HasMaxLength(20);

            entity.Property(s => s.Email)
                .HasMaxLength(320);

            entity.Property(s => s.Phone)
                .HasMaxLength(30);

            entity.Property(s => s.Address)
                .HasMaxLength(250);

            entity.Property(s => s.Notes)
                .HasMaxLength(500);

            entity.HasOne(s => s.Company)
                .WithMany()
                .HasForeignKey(s => s.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(s => s.CompanyId);
            entity.HasIndex(s => new { s.CompanyId, s.Identification })
                .IsUnique()
                .HasFilter(@"""Identification"" IS NOT NULL");
        });

        modelBuilder.Entity<PurchaseReceipt>(entity =>
        {
            entity.Property(e => e.RequestHash).HasMaxLength(64);
            entity.HasIndex(e => new { e.CompanyId, e.RequestId }).IsUnique()
                .HasFilter("\"RequestId\" IS NOT NULL");
            entity.ToTable(t => t.HasCheckConstraint("CK_PurchaseReceipt_Request",
                """("RequestId" IS NULL AND "RequestHash" IS NULL AND "RequestEmissionPointId" IS NULL) OR ("RequestId" IS NOT NULL AND "RequestId" <> '00000000-0000-0000-0000-000000000000'::uuid AND "RequestHash" IS NOT NULL AND "RequestHash" ~ '^[0-9A-F]{64}$' AND "RequestEmissionPointId" IS NOT NULL AND "RequestEmissionPointId" > 0)"""));
            entity.Property(r => r.ReceiptNumber)
                .HasMaxLength(50);

            entity.Property(r => r.SupplierDocumentNumber)
                .HasMaxLength(50);

            entity.Property(r => r.ReceiptBusinessDate)
                .HasColumnType("date")
                .HasDefaultValueSql("CURRENT_DATE");

            entity.Property(r => r.ReceiptTimeZoneIdSnapshot)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.Property(r => r.CanceledBusinessDate)
                .HasColumnType("date");

            entity.Property(r => r.CanceledTimeZoneIdSnapshot)
                .HasMaxLength(100);

            entity.Property(r => r.Status)
                .HasConversion<int>();

            entity.Property(r => r.Subtotal)
                .HasPrecision(18, 4);

            entity.Property(r => r.Notes)
                .HasMaxLength(500);

            entity.Property(r => r.CancelReason)
                .HasMaxLength(500);

            entity.HasIndex(r => new { r.CompanyId, r.EstablishmentId, r.ReceiptDate });
            entity.HasIndex(r => new { r.CompanyId, r.SupplierId, r.ReceiptDate });
            entity.HasIndex(r => new { r.CompanyId, r.Status, r.ReceiptDate });
            entity.HasIndex(r => new { r.CompanyId, r.EstablishmentId, r.ReceiptBusinessDate });
            entity.HasIndex(r => new { r.CompanyId, r.Status, r.ReceiptBusinessDate });
            entity.HasIndex(r => new { r.CompanyId, r.Status, r.CanceledBusinessDate });
            entity.HasIndex(r => new { r.CompanyId, r.ReceiptNumber });
            entity.HasIndex(r => new { r.CompanyId, r.SupplierDocumentNumber });

            entity.HasOne(r => r.Company)
                .WithMany()
                .HasForeignKey(r => r.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.Establishment)
                .WithMany()
                .HasForeignKey(r => r.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.Supplier)
                .WithMany()
                .HasForeignKey(r => r.SupplierId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.CreatedByUser)
                .WithMany()
                .HasForeignKey(r => r.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.CanceledByUser)
                .WithMany()
                .HasForeignKey(r => r.CanceledByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PurchaseReceiptItem>(entity =>
        {
            entity.Property(i => i.Quantity)
                .HasPrecision(18, 4);

            entity.Property(i => i.UnitCost)
                .HasPrecision(18, 4);

            entity.Property(i => i.LineTotal)
                .HasPrecision(18, 4);

            entity.Property(i => i.PreviousProductCost)
                .HasPrecision(18, 4);

            entity.Property(i => i.AppliedProductCost)
                .HasPrecision(18, 4);

            entity.Property(i => i.ProductCostAfterCancellation)
                .HasPrecision(18, 4);

            entity.Property(i => i.Notes)
                .HasMaxLength(300);

            entity.HasIndex(i => i.PurchaseReceiptId);
            entity.HasIndex(i => i.ProductId);

            entity.HasOne(i => i.PurchaseReceipt)
                .WithMany(r => r.Items)
                .HasForeignKey(i => i.PurchaseReceiptId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(i => i.Product)
                .WithMany()
                .HasForeignKey(i => i.ProductId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ProductCostEvent>(entity =>
        {
            entity.Property(e => e.PreviousCost)
                .HasPrecision(18, 4);

            entity.Property(e => e.Cost)
                .HasPrecision(18, 4);

            entity.Property(e => e.SourceType)
                .HasConversion<int>();

            entity.HasIndex(e => new { e.ProductId, e.Revision })
                .IsUnique();

            entity.HasIndex(e => e.PurchaseReceiptItemId)
                .IsUnique()
                .HasFilter(@"""PurchaseReceiptItemId"" IS NOT NULL");

            entity.HasOne(e => e.Company)
                .WithMany()
                .HasForeignKey(e => e.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.Product)
                .WithMany()
                .HasForeignKey(e => e.ProductId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.PurchaseReceiptItem)
                .WithMany()
                .HasForeignKey(e => e.PurchaseReceiptItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.CreatedByUser)
                .WithMany()
                .HasForeignKey(e => e.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.ToTable(table => table.HasCheckConstraint(
                "CK_ProductCostEvents_Source",
                "(\"SourceType\" = 2 AND \"PurchaseReceiptItemId\" IS NOT NULL) OR "
                + "(\"SourceType\" IN (0, 1) AND \"PurchaseReceiptItemId\" IS NULL)"));
        });



        modelBuilder.Entity<ProductStock>(entity =>
        {
            entity.Property(ps => ps.Quantity)
                .HasPrecision(18, 4);

            entity.HasIndex(ps => new { ps.ProductId, ps.CompanyId, ps.EstablishmentId })
                .IsUnique();

            entity.HasOne(ps => ps.Product)
                .WithMany()
                .HasForeignKey(ps => ps.ProductId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(ps => ps.Company)
                .WithMany()
                .HasForeignKey(ps => ps.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(ps => ps.Establishment)
                .WithMany()
                .HasForeignKey(ps => ps.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<InventoryMovement>(entity =>
        {
            entity.Property(e => e.RequestHash).HasMaxLength(64);
            entity.HasIndex(e => new { e.CompanyId, e.RequestId }).IsUnique()
                .HasFilter("\"RequestId\" IS NOT NULL");
            entity.ToTable(t => t.HasCheckConstraint("CK_InventoryMovement_Request",
                """("RequestId" IS NULL AND "RequestHash" IS NULL AND "RequestEmissionPointId" IS NULL) OR ("RequestId" IS NOT NULL AND "RequestId" <> '00000000-0000-0000-0000-000000000000'::uuid AND "RequestHash" IS NOT NULL AND "RequestHash" ~ '^[0-9A-F]{64}$' AND "RequestEmissionPointId" IS NOT NULL AND "RequestEmissionPointId" > 0 AND "SourceType" IN (1, 2, 3))"""));
            entity.Property(im => im.SourceType)
                .HasConversion<int>();

            entity.Property(im => im.Quantity)
                .HasPrecision(18, 4);

            entity.Property(im => im.StockBefore)
                .HasPrecision(18, 4);

            entity.Property(im => im.StockAfter)
                .HasPrecision(18, 4);

            entity.Property(im => im.BusinessDate)
                .HasColumnType("date")
                .HasDefaultValueSql("CURRENT_DATE");

            entity.Property(im => im.TimeZoneIdSnapshot)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.HasIndex(im => new { im.ProductId, im.CompanyId, im.EstablishmentId, im.CreatedAt });
            entity.HasIndex(im => new { im.CompanyId, im.EstablishmentId, im.CreatedAt });
            entity.HasIndex(im => new { im.CompanyId, im.EstablishmentId, im.ProductId, im.CreatedAt });
            entity.HasIndex(im => new { im.CompanyId, im.EstablishmentId, im.BusinessDate });
            entity.HasIndex(im => new { im.CompanyId, im.EstablishmentId, im.ProductId, im.BusinessDate });
            entity.HasIndex(im => new { im.SourceType, im.SourceId });
            entity.HasIndex(im => new { im.SourceType, im.SourceId, im.SourceLineId })
                .IsUnique()
                .HasFilter(@"""SourceId"" IS NOT NULL AND ""SourceLineId"" IS NOT NULL AND ""SourceType"" IN (4, 5, 6, 7, 8, 9, 10)");

            entity.HasOne(im => im.Product)
                .WithMany()
                .HasForeignKey(im => im.ProductId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(im => im.Company)
                .WithMany()
                .HasForeignKey(im => im.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(im => im.Establishment)
                .WithMany()
                .HasForeignKey(im => im.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(im => im.User)
                .WithMany()
                .HasForeignKey(im => im.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<InventoryTransfer>(entity =>
        {
            entity.Property(t => t.BusinessDate).HasColumnType("date");
            entity.Property(t => t.TimeZoneIdSnapshot).IsRequired().HasMaxLength(100);
            entity.Property(t => t.Reference).HasMaxLength(100);
            entity.Property(t => t.Notes).HasMaxLength(500);
            entity.HasIndex(t => new { t.CompanyId, t.RequestId }).IsUnique();
            entity.HasIndex(t => new { t.CompanyId, t.SourceEstablishmentId, t.BusinessDate });
            entity.HasIndex(t => new { t.CompanyId, t.DestinationEstablishmentId, t.BusinessDate });
            entity.ToTable(table => table.HasCheckConstraint(
                "CK_InventoryTransfers_DifferentEstablishments",
                @"""SourceEstablishmentId"" <> ""DestinationEstablishmentId"""));
            entity.HasOne(t => t.Company).WithMany().HasForeignKey(t => t.CompanyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(t => t.SourceEstablishment).WithMany().HasForeignKey(t => t.SourceEstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(t => t.DestinationEstablishment).WithMany().HasForeignKey(t => t.DestinationEstablishmentId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(t => t.CreatedByUser).WithMany().HasForeignKey(t => t.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<InventoryTransferItem>(entity =>
        {
            entity.Property(i => i.Quantity).HasPrecision(18, 4);
            entity.HasIndex(i => new { i.InventoryTransferId, i.ProductId }).IsUnique();
            entity.HasIndex(i => i.SourceMovementId).IsUnique();
            entity.HasIndex(i => i.DestinationMovementId).IsUnique();
            entity.ToTable(table => table.HasCheckConstraint("CK_InventoryTransferItems_Quantity_Positive", @"""Quantity"" > 0"));
            entity.HasOne(i => i.InventoryTransfer).WithMany(t => t.Items).HasForeignKey(i => i.InventoryTransferId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(i => i.Product).WithMany().HasForeignKey(i => i.ProductId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(i => i.SourceMovement).WithMany().HasForeignKey(i => i.SourceMovementId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(i => i.DestinationMovement).WithMany().HasForeignKey(i => i.DestinationMovementId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Product>(entity =>
        {
            entity.Property(e => e.TracksInventory).HasDefaultValue(true).HasSentinel(true);
            entity.Property(p => p.Name)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(p => p.Barcode)
                .HasMaxLength(100);

            entity.Property(p => p.InternalCode)
                .HasMaxLength(100);

            entity.Property(p => p.Price)
                .HasPrecision(18, 2);

            entity.Property(p => p.Cost)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(p => p.LastCostRevision)
                .HasDefaultValue(0L);

            entity.Property(p => p.MinimumStock)
                .HasPrecision(18, 4)
                .HasSentinel(3m)
                .HasDefaultValue(3m);

            entity.Property(p => p.VatCategory)
                .HasConversion<int>()
                .HasDefaultValue(ProductVatCategory.Vat15);

            entity.HasOne(p => p.Company)
                .WithMany()
                .HasForeignKey(p => p.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(p => p.Category)
                .WithMany(c => c.Products)
                .HasForeignKey(p => p.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(p => p.CurrentCostEvent)
                .WithMany()
                .HasForeignKey(p => p.CurrentCostEventId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(p => p.CompanyId);
            entity.HasIndex(p => p.CategoryId);
            entity.HasIndex(p => p.CurrentCostEventId)
                .IsUnique()
                .HasFilter(@"""CurrentCostEventId"" IS NOT NULL");
            entity.HasIndex(p => new { p.CompanyId, p.Barcode })
                .IsUnique()
                .HasFilter(@"""Barcode"" IS NOT NULL");
            entity.HasIndex(p => new { p.CompanyId, p.InternalCode })
                .IsUnique()
                .HasFilter(@"""InternalCode"" IS NOT NULL");
        });

        modelBuilder.Entity<DocumentSequence>(entity =>
        {
            entity.Property(ds => ds.DocumentType)
                .HasConversion<int>();

            entity.HasIndex(ds => new { ds.CompanyId, ds.EstablishmentId, ds.EmissionPointId, ds.DocumentType })
                .IsUnique();

            entity.HasOne(ds => ds.Company)
                .WithMany()
                .HasForeignKey(ds => ds.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(ds => ds.Establishment)
                .WithMany()
                .HasForeignKey(ds => ds.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(ds => ds.EmissionPoint)
                .WithMany()
                .HasForeignKey(ds => ds.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<DocumentSequenceAudit>(entity =>
        {
            entity.Property(a => a.DocumentType)
                .HasConversion<int>();

            entity.Property(a => a.Reason)
                .IsRequired()
                .HasMaxLength(500);

            entity.HasIndex(a => new { a.CompanyId, a.CreatedAt });
            entity.HasIndex(a => new { a.DocumentSequenceId, a.CreatedAt });

            entity.HasOne(a => a.DocumentSequence)
                .WithMany()
                .HasForeignKey(a => a.DocumentSequenceId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.Company)
                .WithMany()
                .HasForeignKey(a => a.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.Establishment)
                .WithMany()
                .HasForeignKey(a => a.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.EmissionPoint)
                .WithMany()
                .HasForeignKey(a => a.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.User)
                .WithMany()
                .HasForeignKey(a => a.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CashSession>(entity =>
        {
            entity.Property(e => e.RequestHash).HasMaxLength(64);
            entity.HasIndex(e => new { e.CompanyId, e.RequestId }).IsUnique()
                .HasFilter("\"RequestId\" IS NOT NULL");
            entity.ToTable(t => t.HasCheckConstraint("CK_CashSession_Request",
                """("RequestId" IS NULL AND "RequestHash" IS NULL) OR ("RequestId" IS NOT NULL AND "RequestId" <> '00000000-0000-0000-0000-000000000000'::uuid AND "RequestHash" IS NOT NULL AND "RequestHash" ~ '^[0-9A-F]{64}$')"""));
            entity.Property(s => s.Status)
                .HasConversion<int>();

            entity.Property(s => s.OpeningAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.ExpectedCashAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.CountedCashAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.DifferenceAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.CashSalesAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.CardSalesAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.TransferSalesAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.OtherSalesAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.CashInAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.CashOutAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.OpenBusinessDate)
                .HasColumnType("date")
                .HasDefaultValueSql("CURRENT_DATE");

            entity.Property(s => s.OpenTimeZoneIdSnapshot)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.Property(s => s.ClosedBusinessDate)
                .HasColumnType("date");

            entity.Property(s => s.ClosedTimeZoneIdSnapshot)
                .HasMaxLength(100);

            entity.Property(s => s.OpeningNotes)
                .HasMaxLength(500);

            entity.Property(s => s.ClosingNotes)
                .HasMaxLength(500);

            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.Status });
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.OpenBusinessDate });
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.OpenedByUserId })
                .IsUnique()
                .HasFilter(@"""Status"" = 1");

            entity.HasOne(s => s.Company)
                .WithMany()
                .HasForeignKey(s => s.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.Establishment)
                .WithMany()
                .HasForeignKey(s => s.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.EmissionPoint)
                .WithMany()
                .HasForeignKey(s => s.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.OpenedByUser)
                .WithMany()
                .HasForeignKey(s => s.OpenedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.ClosedByUser)
                .WithMany()
                .HasForeignKey(s => s.ClosedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PaymentSettlement>(entity =>
        {
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PaymentSettlements_Method", "\"PaymentMethod\" IN (1, 2, 3)");
                table.HasCheckConstraint("CK_PaymentSettlements_NonnegativeComponents",
                    "\"GrossSalesAmount\" >= 0 AND \"VoidAmount\" >= 0 AND \"RefundAmount\" >= 0");
                table.HasCheckConstraint("CK_PaymentSettlements_ExpectedNet",
                    "\"ExpectedNetAmount\" = \"GrossSalesAmount\" - \"VoidAmount\" - \"RefundAmount\"");
                table.HasCheckConstraint("CK_PaymentSettlements_Difference",
                    "\"DifferenceAmount\" = \"SettledAmount\" - \"ExpectedNetAmount\"");
            });
            entity.Property(s => s.BusinessDate).HasColumnType("date");
            entity.Property(s => s.PaymentMethod).HasConversion<int>();
            entity.Property(s => s.GrossSalesAmount).HasPrecision(18, 2);
            entity.Property(s => s.VoidAmount).HasPrecision(18, 2);
            entity.Property(s => s.RefundAmount).HasPrecision(18, 2);
            entity.Property(s => s.ExpectedNetAmount).HasPrecision(18, 2);
            entity.Property(s => s.SettledAmount).HasPrecision(18, 2);
            entity.Property(s => s.DifferenceAmount).HasPrecision(18, 2);
            entity.Property(s => s.Reference).HasMaxLength(150);
            entity.Property(s => s.Notes).HasMaxLength(500);
            entity.Property(s => s.TimeZoneIdSnapshot).IsRequired().HasMaxLength(100);
            entity.HasIndex(s => new { s.CompanyId, s.RequestId }).IsUnique();
            entity.HasIndex(s => new
            {
                s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.BusinessDate, s.PaymentMethod
            }).IsUnique().HasDatabaseName("UX_PaymentSettlements_ContextDateMethod");
            entity.HasOne(s => s.Company).WithMany().HasForeignKey(s => s.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(s => s.Establishment).WithMany().HasForeignKey(s => s.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(s => s.EmissionPoint).WithMany().HasForeignKey(s => s.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(s => s.ReconciledByUser).WithMany().HasForeignKey(s => s.ReconciledByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CashMovement>(entity =>
        {
            entity.HasIndex(e => e.CompanyId);
            entity.Property(e => e.RequestHash).HasMaxLength(64);
            entity.HasIndex(e => new { e.CompanyId, e.RequestId }).IsUnique()
                .HasFilter("\"RequestId\" IS NOT NULL");
            entity.ToTable(t => t.HasCheckConstraint("CK_CashMovement_Request",
                """("RequestId" IS NULL AND "RequestHash" IS NULL) OR ("RequestId" IS NOT NULL AND "RequestId" <> '00000000-0000-0000-0000-000000000000'::uuid AND "RequestHash" IS NOT NULL AND "RequestHash" ~ '^[0-9A-F]{64}$')"""));
            entity.Property(m => m.Type)
                .HasConversion<int>();

            entity.Property(m => m.Amount)
                .HasPrecision(18, 2);

            entity.Property(m => m.Reason)
                .IsRequired()
                .HasMaxLength(300);

            entity.Property(m => m.BusinessDate)
                .HasColumnType("date")
                .HasDefaultValueSql("CURRENT_DATE");

            entity.Property(m => m.TimeZoneIdSnapshot)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.HasIndex(m => new { m.CashSessionId, m.BusinessDate });

            entity.HasOne(m => m.CashSession)
                .WithMany(s => s.Movements)
                .HasForeignKey(m => m.CashSessionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(m => m.Company)
                .WithMany()
                .HasForeignKey(m => m.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(m => m.Establishment)
                .WithMany()
                .HasForeignKey(m => m.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(m => m.EmissionPoint)
                .WithMany()
                .HasForeignKey(m => m.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(m => m.User)
                .WithMany()
                .HasForeignKey(m => m.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Sale>(entity =>
        {
            entity.HasIndex(s => new { s.CompanyId, s.RequestId }).IsUnique()
                .HasFilter("\"RequestId\" IS NOT NULL");
            entity.Property(s => s.RequestHash).HasMaxLength(64);
            entity.Property(s => s.CashReceived).HasPrecision(18, 2);
            entity.Property(s => s.CashChange).HasPrecision(18, 2);
            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_Sales_VoidAuditComplete",
                    "(\"VoidCashEffect\" IS NULL OR (\"Status\" = 2 AND \"VoidedAt\" IS NOT NULL AND \"VoidedByUserId\" IS NOT NULL AND \"VoidReason\" IS NOT NULL AND \"VoidBusinessDate\" IS NOT NULL AND \"VoidTimeZoneIdSnapshot\" IS NOT NULL))");
                table.HasCheckConstraint("CK_Sales_RequestIdentity",
                    "(\"RequestId\" IS NULL AND \"RequestHash\" IS NULL) OR (\"RequestId\" IS NOT NULL AND \"RequestHash\" IS NOT NULL AND \"RequestId\" <> '00000000-0000-0000-0000-000000000000'::uuid AND length(\"RequestHash\") = 64)");
                table.HasCheckConstraint("CK_Sales_CashReceived",
                    "(\"RequestId\" IS NULL) OR (\"PaymentMethod\" = 0 AND \"CashReceived\" IS NOT NULL AND \"CashChange\" IS NOT NULL AND \"CashReceived\" >= \"Total\" AND \"CashChange\" = \"CashReceived\" - \"Total\") OR (\"PaymentMethod\" <> 0 AND \"CashReceived\" IS NULL AND \"CashChange\" IS NULL)");
                table.HasCheckConstraint(
                    "CK_Sales_VoidCashLinks",
                    "((\"VoidCashEffect\" IS NULL AND \"VoidCashSessionId\" IS NULL AND \"VoidCashMovementId\" IS NULL) OR (\"VoidCashEffect\" = 1 AND \"VoidCashSessionId\" IS NOT NULL AND \"VoidCashMovementId\" IS NULL) OR (\"VoidCashEffect\" = 2 AND \"VoidCashSessionId\" IS NOT NULL AND \"VoidCashMovementId\" IS NOT NULL) OR (\"VoidCashEffect\" = 3 AND \"VoidCashSessionId\" IS NULL AND \"VoidCashMovementId\" IS NULL))");
            });

            entity.Property(s => s.Status)
                .HasConversion<int>()
                .HasDefaultValue(SaleStatus.Completed);

            entity.Property(s => s.PaymentMethod)
                .HasConversion<int>();

            entity.Property(s => s.VoidCashEffect)
                .HasConversion<int>();

            entity.Property(s => s.DocumentType)
                .HasConversion<int>();

            entity.Property(s => s.DocumentStatus)
                .HasConversion<int>()
                .HasDefaultValue(SaleDocumentStatus.NotRequired);

            entity.Property(s => s.GrossSubtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.DiscountAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.Subtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.TaxAmount)
                .HasPrecision(18, 2);

            entity.Property(s => s.Vat15Subtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.Vat5Subtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.Vat0Subtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.VatExemptSubtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.VatNotSubjectSubtotal)
                .HasPrecision(18, 2);

            entity.Property(s => s.Total)
                .HasPrecision(18, 2);

            entity.Property(s => s.TotalCost)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(s => s.GrossProfit)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(s => s.GrossMarginPercent)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(s => s.BusinessDate)
                .HasColumnType("date")
                .HasDefaultValueSql("CURRENT_DATE");

            entity.Property(s => s.TimeZoneIdSnapshot)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.Property(s => s.BuyerNameSnapshot)
                .HasMaxLength(300);

            entity.Property(s => s.BuyerIdentificationTypeSnapshot)
                .HasMaxLength(2);

            entity.Property(s => s.BuyerIdentificationSnapshot)
                .HasMaxLength(20);

            entity.Property(s => s.BuyerAddressSnapshot)
                .HasMaxLength(300);

            entity.Property(s => s.BuyerEmailSnapshot)
                .HasMaxLength(320);

            entity.Property(s => s.Number)
                .HasMaxLength(50);

            entity.Property(s => s.EstablishmentCodeSnapshot)
                .HasMaxLength(3);

            entity.Property(s => s.EmissionPointCodeSnapshot)
                .HasMaxLength(3);

            entity.Property(s => s.AccessKey)
                .HasMaxLength(49);

            entity.Property(s => s.AuthorizationNumber)
                .HasMaxLength(50);

            entity.Property(s => s.SriNumericCode)
                .HasMaxLength(8);

            entity.Property(s => s.SriXmlDraft)
                .HasColumnType("text");

            entity.Property(s => s.SriSignedXml)
                .HasColumnType("text");

            entity.Property(s => s.SriSignatureHash)
                .HasMaxLength(64);

            entity.Property(s => s.SriSigningCertificateThumbprint)
                .HasMaxLength(100);

            entity.Property(s => s.SriSigningCertificateSubject)
                .HasMaxLength(500);

            entity.Property(s => s.SriSigningCertificateSerialNumber)
                .HasMaxLength(100);

            entity.Property(s => s.SriReceptionStatus)
                .HasMaxLength(50);

            entity.Property(s => s.SriAuthorizationStatus)
                .HasMaxLength(50);

            entity.Property(s => s.SriLastSubmissionError)
                .HasMaxLength(1000);

            entity.Property(s => s.Notes)
                .HasMaxLength(500);

            entity.Property(s => s.VoidReason)
                .HasMaxLength(500);

            entity.Property(s => s.VoidBusinessDate)
                .HasColumnType("date");

            entity.Property(s => s.VoidTimeZoneIdSnapshot)
                .HasMaxLength(100);

            entity.HasIndex(s => s.CompanyId);
            entity.HasIndex(s => s.EstablishmentId);
            entity.HasIndex(s => s.EmissionPointId);
            entity.HasIndex(s => s.CustomerId);
            entity.HasIndex(s => s.CashSessionId);
            entity.HasIndex(s => s.VoidedByUserId);
            entity.HasIndex(s => s.VoidCashSessionId);
            entity.HasIndex(s => s.VoidCashMovementId)
                .IsUnique()
                .HasFilter("\"VoidCashMovementId\" IS NOT NULL");
            entity.HasIndex(s => s.CreatedAt);
            entity.HasIndex(s => s.Status);
            entity.HasIndex(s => s.Number);
            entity.HasIndex(s => s.DocumentStatus);
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.DocumentType, s.Sequential })
                .IsUnique()
                .HasFilter(@"""Sequential"" IS NOT NULL");
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.CreatedAt });
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.BusinessDate });
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.BusinessDate, s.PaymentMethod });
            entity.HasIndex(s => new { s.CompanyId, s.EstablishmentId, s.EmissionPointId, s.VoidBusinessDate, s.PaymentMethod })
                .HasFilter("\"VoidBusinessDate\" IS NOT NULL");

            entity.HasOne(s => s.User)
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.VoidedByUser)
                .WithMany()
                .HasForeignKey(s => s.VoidedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.Customer)
                .WithMany()
                .HasForeignKey(s => s.CustomerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.CashSession)
                .WithMany(c => c.Sales)
                .HasForeignKey(s => s.CashSessionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.VoidCashSession)
                .WithMany()
                .HasForeignKey(s => s.VoidCashSessionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.VoidCashMovement)
                .WithMany()
                .HasForeignKey(s => s.VoidCashMovementId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.Company)
                .WithMany()
                .HasForeignKey(s => s.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.Establishment)
                .WithMany()
                .HasForeignKey(s => s.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.EmissionPoint)
                .WithMany()
                .HasForeignKey(s => s.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CreditNote>(entity =>
        {
            entity.ToTable(table => table.HasCheckConstraint(
                "CK_CreditNotes_InventoryReturnAuditComplete",
                "((\"InventoryReturnedAt\" IS NULL AND \"InventoryReturnedByUserId\" IS NULL AND \"InventoryReturnNotes\" IS NULL) OR (\"InventoryReturnedAt\" IS NOT NULL AND \"InventoryReturnedByUserId\" IS NOT NULL))"));

            entity.Property(cn => cn.DocumentStatus)
                .HasConversion<int>();

            entity.Property(cn => cn.BusinessDate)
                .HasColumnType("date");

            entity.Property(cn => cn.TimeZoneIdSnapshot)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValue("America/Guayaquil");

            entity.Property(cn => cn.BuyerNameSnapshot)
                .HasMaxLength(300);

            entity.Property(cn => cn.BuyerIdentificationTypeSnapshot)
                .HasMaxLength(2);

            entity.Property(cn => cn.BuyerIdentificationSnapshot)
                .HasMaxLength(20);

            entity.Property(cn => cn.BuyerAddressSnapshot)
                .HasMaxLength(300);

            entity.Property(cn => cn.BuyerEmailSnapshot)
                .HasMaxLength(320);

            entity.Property(cn => cn.OriginalSaleNumberSnapshot)
                .HasMaxLength(50);

            entity.Property(cn => cn.OriginalSaleAccessKeySnapshot)
                .HasMaxLength(49);

            entity.Property(cn => cn.OriginalSaleAuthorizationNumberSnapshot)
                .HasMaxLength(50);

            entity.Property(cn => cn.Reason)
                .IsRequired()
                .HasMaxLength(300);

            entity.Property(cn => cn.Notes)
                .HasMaxLength(500);

            entity.Property(cn => cn.CancellationReason)
                .HasMaxLength(300);

            entity.Property(cn => cn.Number)
                .HasMaxLength(50);

            entity.Property(cn => cn.EstablishmentCodeSnapshot)
                .HasMaxLength(3);

            entity.Property(cn => cn.EmissionPointCodeSnapshot)
                .HasMaxLength(3);

            entity.Property(cn => cn.AccessKey)
                .HasMaxLength(49);

            entity.Property(cn => cn.AuthorizationNumber)
                .HasMaxLength(50);

            entity.Property(cn => cn.SriNumericCode)
                .HasMaxLength(8);

            entity.Property(cn => cn.SriXmlDraft)
                .HasColumnType("text");

            entity.Property(cn => cn.SriSignedXml)
                .HasColumnType("text");

            entity.Property(cn => cn.SriSignedAt)
                .IsRequired(false);

            entity.Property(cn => cn.SriSignatureHash)
                .HasMaxLength(64);

            entity.Property(cn => cn.SriSigningCertificateThumbprint)
                .HasMaxLength(100);

            entity.Property(cn => cn.SriSigningCertificateSubject)
                .HasMaxLength(500);

            entity.Property(cn => cn.SriSigningCertificateSerialNumber)
                .HasMaxLength(100);

            entity.Property(cn => cn.SriReceptionStatus)
                .HasMaxLength(50);

            entity.Property(cn => cn.SriAuthorizationStatus)
                .HasMaxLength(50);

            entity.Property(cn => cn.SriLastSubmissionError)
                .HasMaxLength(1000);

            entity.Property(cn => cn.InventoryReturnNotes)
                .HasMaxLength(500);

            entity.Property(cn => cn.GrossSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.DiscountAmount)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.Subtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.TaxAmount)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.Vat15Subtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.Vat5Subtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.Vat0Subtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.VatExemptSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.VatNotSubjectSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cn => cn.Total)
                .HasPrecision(18, 2);

            entity.HasIndex(cn => cn.CompanyId);
            entity.HasIndex(cn => cn.EstablishmentId);
            entity.HasIndex(cn => cn.EmissionPointId);
            entity.HasIndex(cn => cn.OriginalSaleId);
            entity.HasIndex(cn => cn.CustomerId);
            entity.HasIndex(cn => cn.CreatedAt);
            entity.HasIndex(cn => cn.BusinessDate);
            entity.HasIndex(cn => cn.DocumentStatus);
            entity.HasIndex(cn => cn.Number);
            entity.HasIndex(cn => cn.CancelledByUserId);
            entity.HasIndex(cn => cn.InventoryReturnedByUserId);
            entity.HasIndex(cn => new { cn.CompanyId, cn.EstablishmentId, cn.EmissionPointId, cn.Sequential })
                .IsUnique()
                .HasFilter(@"""Sequential"" IS NOT NULL");

            entity.HasOne(cn => cn.Company)
                .WithMany()
                .HasForeignKey(cn => cn.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.Establishment)
                .WithMany()
                .HasForeignKey(cn => cn.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.EmissionPoint)
                .WithMany()
                .HasForeignKey(cn => cn.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.User)
                .WithMany()
                .HasForeignKey(cn => cn.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.OriginalSale)
                .WithMany()
                .HasForeignKey(cn => cn.OriginalSaleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.Customer)
                .WithMany()
                .HasForeignKey(cn => cn.CustomerId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.CancelledByUser)
                .WithMany()
                .HasForeignKey(cn => cn.CancelledByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cn => cn.InventoryReturnedByUser)
                .WithMany()
                .HasForeignKey(cn => cn.InventoryReturnedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CreditNoteRefund>(entity =>
        {
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_CreditNoteRefunds_AmountPositive", "\"Amount\" > 0");
                table.HasCheckConstraint("CK_CreditNoteRefunds_Method", "\"Method\" IN (0, 1, 2, 3)");
                table.HasCheckConstraint("CK_CreditNoteRefunds_CashLinks",
                    "((\"Method\" = 0 AND \"CashSessionId\" IS NOT NULL AND \"CashMovementId\" IS NOT NULL) OR (\"Method\" <> 0 AND \"CashSessionId\" IS NULL AND \"CashMovementId\" IS NULL))");
            });

            entity.Property(r => r.Amount).HasPrecision(18, 2);
            entity.Property(r => r.Method).HasConversion<int>();
            entity.Property(r => r.BusinessDate).HasColumnType("date");
            entity.Property(r => r.TimeZoneIdSnapshot).IsRequired().HasMaxLength(100);
            entity.Property(r => r.Reference).HasMaxLength(150);
            entity.Property(r => r.Notes).HasMaxLength(500);

            entity.HasIndex(r => r.CreditNoteId).IsUnique();
            entity.HasIndex(r => new { r.CompanyId, r.EstablishmentId, r.BusinessDate });
            entity.HasIndex(r => new { r.CompanyId, r.EstablishmentId, r.EmissionPointId, r.BusinessDate, r.Method });
            entity.HasIndex(r => r.RefundedByUserId);
            entity.HasIndex(r => r.CashSessionId);
            entity.HasIndex(r => r.CashMovementId).IsUnique()
                .HasFilter("\"CashMovementId\" IS NOT NULL");

            entity.HasOne(r => r.CreditNote).WithOne(cn => cn.FinancialRefund)
                .HasForeignKey<CreditNoteRefund>(r => r.CreditNoteId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.Company).WithMany().HasForeignKey(r => r.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.Establishment).WithMany().HasForeignKey(r => r.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.EmissionPoint).WithMany().HasForeignKey(r => r.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.RefundedByUser).WithMany().HasForeignKey(r => r.RefundedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.CashSession).WithMany().HasForeignKey(r => r.CashSessionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(r => r.CashMovement).WithMany().HasForeignKey(r => r.CashMovementId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CreditNoteItem>(entity =>
        {
            entity.Property(e => e.TracksInventorySnapshot).HasDefaultValue(true).HasSentinel(true);
            entity.Property(cni => cni.ProductNameSnapshot)
                .IsRequired()
                .HasMaxLength(300);

            entity.Property(cni => cni.ProductMainCodeSnapshot)
                .IsRequired()
                .HasMaxLength(25);

            entity.Property(cni => cni.ProductAuxiliaryCodeSnapshot)
                .HasMaxLength(25);

            entity.Property(cni => cni.Quantity)
                .HasPrecision(18, 4);

            entity.Property(cni => cni.UnitPrice)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.UnitCost)
                .HasPrecision(18, 4);

            entity.Property(cni => cni.GrossSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.DiscountAmount)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.NetSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.LineSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.VatCategory)
                .HasConversion<int>();

            entity.Property(cni => cni.VatRate)
                .HasPrecision(18, 4);

            entity.Property(cni => cni.TaxableSubtotal)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.TaxAmount)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.LineTotal)
                .HasPrecision(18, 2);

            entity.Property(cni => cni.LineCost)
                .HasPrecision(18, 4);

            entity.HasIndex(cni => cni.CreditNoteId);
            entity.HasIndex(cni => cni.SaleItemId);
            entity.HasIndex(cni => cni.ProductId);

            entity.HasOne(cni => cni.CreditNote)
                .WithMany(cn => cn.Items)
                .HasForeignKey(cni => cni.CreditNoteId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(cni => cni.SaleItem)
                .WithMany()
                .HasForeignKey(cni => cni.SaleItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(cni => cni.Product)
                .WithMany()
                .HasForeignKey(cni => cni.ProductId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SriSubmissionAttempt>(entity =>
        {
            entity.ToTable(table => table.HasCheckConstraint(
                "CK_SriSubmissionAttempts_ExactlyOneDocument",
                "((\"SaleId\" IS NOT NULL AND \"CreditNoteId\" IS NULL) OR (\"SaleId\" IS NULL AND \"CreditNoteId\" IS NOT NULL))"));

            entity.Property(a => a.SaleId)
                .IsRequired(false);

            entity.Property(a => a.CreditNoteId)
                .IsRequired(false);

            entity.Property(a => a.AccessKey)
                .IsRequired()
                .HasMaxLength(49);

            entity.Property(a => a.AttemptType)
                .HasConversion<int>();

            entity.Property(a => a.Status)
                .HasConversion<int>();

            entity.Property(a => a.ReceptionStatus)
                .HasMaxLength(50);

            entity.Property(a => a.AuthorizationStatus)
                .HasMaxLength(50);

            entity.Property(a => a.AuthorizationNumber)
                .HasMaxLength(50);

            entity.Property(a => a.RequestXmlSnapshot)
                .HasColumnType("text");

            entity.Property(a => a.ResponseXml)
                .HasColumnType("text");

            entity.Property(a => a.RecoveryReference).HasMaxLength(160);
            entity.Property(a => a.RecoveryReason).HasMaxLength(1000);
            entity.Property(a => a.RecoverySignedXmlHash).HasMaxLength(64);
            entity.HasIndex(a => new { a.CompanyId, a.SaleId }).IsUnique()
                .HasFilter("\"AttemptType\" = 3");
            entity.ToTable(table => table.HasCheckConstraint("CK_SriSubmissionAttempts_ExtraordinaryReception",
                "\"AttemptType\" <> 3 OR (\"SaleId\" IS NOT NULL AND \"RecoveryEvidenceId\" IS NOT NULL AND \"RecoveryReason\" IS NOT NULL AND \"RecoverySignedXmlHash\" IS NOT NULL)"));

            entity.Property(a => a.ErrorCode)
                .HasMaxLength(100);

            entity.Property(a => a.ErrorMessage)
                .HasMaxLength(1000);

            entity.Property(a => a.SriMessageIdentifier)
                .HasMaxLength(100);

            entity.Property(a => a.SriMessageType)
                .HasMaxLength(100);

            entity.Property(a => a.SriMessage)
                .HasMaxLength(1000);

            entity.Property(a => a.SriAdditionalInfo)
                .HasMaxLength(2000);

            entity.HasIndex(a => new { a.SaleId, a.CreatedAt });
            entity.HasIndex(a => new { a.CreditNoteId, a.CreatedAt });
            entity.HasIndex(a => new { a.CompanyId, a.AccessKey });
            entity.HasIndex(a => new { a.CompanyId, a.CreatedAt });
            entity.HasIndex(a => a.AccessKey);

            entity.HasOne(a => a.Sale)
                .WithMany(s => s.SriSubmissionAttempts)
                .HasForeignKey(a => a.SaleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.CreditNote)
                .WithMany(cn => cn.SriSubmissionAttempts)
                .HasForeignKey(a => a.CreditNoteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.Company)
                .WithMany()
                .HasForeignKey(a => a.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.Establishment)
                .WithMany()
                .HasForeignKey(a => a.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.EmissionPoint)
                .WithMany()
                .HasForeignKey(a => a.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.CreatedByUser)
                .WithMany()
                .HasForeignKey(a => a.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SaleInvoiceEmailDelivery>(entity =>
        {
            entity.ToTable(table => table.HasCheckConstraint(
                "CK_SaleInvoiceEmailDeliveries_ExactlyOneDocument",
                "((\"SaleId\" IS NOT NULL AND \"CreditNoteId\" IS NULL) OR (\"SaleId\" IS NULL AND \"CreditNoteId\" IS NOT NULL))"));

            entity.Property(d => d.SaleId)
                .IsRequired(false);

            entity.Property(d => d.CreditNoteId)
                .IsRequired(false);

            entity.Property(d => d.ToEmail)
                .IsRequired()
                .HasMaxLength(320);

            entity.Property(d => d.CcEmail)
                .HasMaxLength(320);

            entity.Property(d => d.Subject)
                .IsRequired()
                .HasMaxLength(180);

            entity.Property(d => d.Status)
                .IsRequired()
                .HasMaxLength(30);

            entity.Property(d => d.DocumentNumberSnapshot)
                .HasMaxLength(50);

            entity.Property(d => d.AuthorizationNumberSnapshot)
                .HasMaxLength(50);

            entity.Property(d => d.ErrorCode)
                .HasMaxLength(100);

            entity.Property(d => d.ErrorMessage)
                .HasMaxLength(500);

            entity.HasIndex(d => new { d.SaleId, d.CreatedAt });
            entity.HasIndex(d => new { d.CreditNoteId, d.CreatedAt });
            entity.HasIndex(d => new { d.CompanyId, d.CreatedAt });
            entity.HasIndex(d => d.SaleId, "IX_InvoiceEmail_OneAutomatic")
                .IsUnique().HasFilter("\"AuthorizationAttemptId\" IS NOT NULL");
            entity.HasIndex(d => d.SaleId, "IX_InvoiceEmail_OneSending")
                .IsUnique().HasFilter("\"SaleId\" IS NOT NULL AND \"Status\" = 'Sending'");
            entity.HasIndex(d => new { d.SaleId, d.CreatedByUserId, d.ManualRequestId }, "IX_InvoiceEmail_ManualRequest")
                .IsUnique().HasFilter("\"ManualRequestId\" IS NOT NULL");
            entity.HasIndex(d => new { d.NextAttemptAt, d.Id }, "IX_InvoiceEmail_Queued")
                .HasFilter("\"Status\" = 'Queued' AND \"AuthorizationAttemptId\" IS NOT NULL");
            entity.HasIndex(d => new { d.SendExpiresAt, d.Id }, "IX_InvoiceEmail_Sending")
                .HasFilter("\"Status\" = 'Sending' AND \"SaleId\" IS NOT NULL");

            entity.HasOne(d => d.AuthorizationAttempt)
                .WithMany()
                .HasForeignKey(d => d.AuthorizationAttemptId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.Sale)
                .WithMany(s => s.InvoiceEmailDeliveries)
                .HasForeignKey(d => d.SaleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.CreditNote)
                .WithMany(cn => cn.EmailDeliveries)
                .HasForeignKey(d => d.CreditNoteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.Company)
                .WithMany()
                .HasForeignKey(d => d.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.Establishment)
                .WithMany()
                .HasForeignKey(d => d.EstablishmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.EmissionPoint)
                .WithMany()
                .HasForeignKey(d => d.EmissionPointId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.CreatedByUser)
                .WithMany()
                .HasForeignKey(d => d.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SaleItem>(entity =>
        {
            entity.Property(e => e.TracksInventorySnapshot).HasDefaultValue(true).HasSentinel(true);
            entity.Property(si => si.Quantity)
                .HasPrecision(18, 4);

            entity.Property(si => si.UnitPrice)
                .HasPrecision(18, 2);

            entity.Property(si => si.UnitCost)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(si => si.GrossSubtotal)
                .HasPrecision(18, 2);

            entity.Property(si => si.DiscountAmount)
                .HasPrecision(18, 2);

            entity.Property(si => si.NetSubtotal)
                .HasPrecision(18, 2);

            entity.Property(si => si.LineSubtotal)
                .HasPrecision(18, 2);

            entity.Property(si => si.VatCategory)
                .HasConversion<int>()
                .HasDefaultValue(ProductVatCategory.Vat15);

            entity.Property(si => si.VatRate)
                .HasPrecision(9, 4);

            entity.Property(si => si.TaxableSubtotal)
                .HasPrecision(18, 2);

            entity.Property(si => si.TaxAmount)
                .HasPrecision(18, 2);

            entity.Property(si => si.LineTotal)
                .HasPrecision(18, 2);

            entity.Property(si => si.LineCost)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(si => si.GrossProfit)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.Property(si => si.GrossMarginPercent)
                .HasPrecision(18, 4)
                .HasDefaultValue(0m);

            entity.HasOne(si => si.Sale)
                .WithMany(s => s.Items)
                .HasForeignKey(si => si.SaleId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(si => si.Product)
                .WithMany()
                .HasForeignKey(si => si.ProductId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(si => si.SaleId);
            entity.HasIndex(si => si.ProductId);
        });
    }
}
