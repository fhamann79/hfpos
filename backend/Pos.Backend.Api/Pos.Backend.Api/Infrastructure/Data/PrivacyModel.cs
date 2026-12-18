using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.Entities;

namespace Pos.Backend.Api.Infrastructure.Data;

internal static class PrivacyModel
{
    public static void Configure(ModelBuilder model)
    {
        model.Entity<PrivacyContractualIdentity>(e =>
        {
            e.ToTable("PrivacyContractualIdentities");
            e.HasKey(x => x.UserId);
            e.Property(x => x.UserId).ValueGeneratedNever();
            e.HasOne<User>().WithOne(x => x.ContractualIdentity).HasForeignKey<PrivacyContractualIdentity>(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyLegalRelease>(e =>
        {
            e.Property(x => x.Version).HasMaxLength(40).IsRequired();
            e.Property(x => x.ApprovalReference).HasMaxLength(240).IsRequired();
            e.HasIndex(x => x.Version).IsUnique();
            e.HasOne<PlatformUser>().WithMany().HasForeignKey(x => x.PlatformUserId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyTenant>(e =>
        {
            e.HasKey(x => x.CompanyId);
            e.Property(x => x.CompanyId).ValueGeneratedNever();
            e.HasIndex(x => x.PublicNoticeId).IsUnique();
            e.HasOne<Company>().WithOne().HasForeignKey<PrivacyTenant>(x => x.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.InitialAdminId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyRepresentation>(e =>
        {
            e.HasAlternateKey(x => new { x.CompanyId, x.UserId, x.Id });
            e.Property(x => x.Reference).HasMaxLength(240).IsRequired();
            e.Property(x => x.CustodyReference).HasMaxLength(240);
            e.Property(x => x.DpaExemptionReference).HasMaxLength(240);
            e.HasIndex(x => x.CompanyId).IsUnique().HasFilter("\"RevokedAt\" IS NULL");
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PlatformUser>().WithMany().HasForeignKey(x => x.VerifiedByPlatformUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PlatformUser>().WithMany().HasForeignKey(x => x.RevokedByPlatformUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PlatformUser>().WithMany().HasForeignKey(x => x.CustodyVerifiedByPlatformUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PrivacyRepresentation>().WithMany()
                .HasForeignKey(x => new { x.CompanyId, x.UserId, x.ReissuedFromId })
                .HasPrincipalKey(x => new { x.CompanyId, x.UserId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyLegalEvidence>(e =>
        {
            e.HasIndex(x => new { x.CompanyId, x.UserId, x.ReleaseId })
                .IsUnique().HasFilter("\"RepresentationId\" IS NULL");
            e.HasIndex(x => new { x.CompanyId, x.UserId, x.ReleaseId, x.Kind, x.RepresentationId })
                .IsUnique().HasFilter("\"RepresentationId\" IS NOT NULL");
            e.Property(x => x.Kind).HasMaxLength(18);
            e.ToTable(t => t.HasCheckConstraint("CK_PrivacyLegalEvidence_Kind",
                """("Kind" = 'PolicyReceived' AND "RepresentationId" IS NULL) OR ("Kind" IN ('TermsAccepted', 'DpaAccepted', 'EnrollmentReceipt') AND "RepresentationId" IS NOT NULL)"""));
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PrivacyRepresentation>().WithMany()
                .HasForeignKey(x => new { x.CompanyId, x.UserId, x.RepresentationId })
                .HasPrincipalKey(x => new { x.CompanyId, x.UserId, x.Id }).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<PrivacyLegalRelease>().WithMany().HasForeignKey(x => x.ReleaseId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyNoticeDraft>(e =>
        {
            e.HasKey(x => x.CompanyId);
            e.Property(x => x.CompanyId).ValueGeneratedNever();
            e.HasOne<Company>().WithOne().HasForeignKey<PrivacyNoticeDraft>(x => x.CompanyId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyNotice>(e =>
        {
            e.HasKey(x => new { x.CompanyId, x.Version });
            e.HasIndex(x => new { x.CompanyId, x.DraftRevision }).IsUnique();
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompanyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.PublishedByUserId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<PrivacyNoticeReceipt>(e =>
        {
            e.HasKey(x => new { x.CompanyId, x.UserId, x.Version });
            e.HasOne<PrivacyNotice>().WithMany().HasForeignKey(x => new { x.CompanyId, x.Version }).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<InternalNotificationRead>(e =>
        {
            e.HasKey(x => new { x.CompanyId, x.UserId, x.Key });
            e.Property(x => x.Key).HasMaxLength(96);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompanyId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
