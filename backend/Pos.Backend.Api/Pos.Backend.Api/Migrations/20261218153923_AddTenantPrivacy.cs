using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Pos.Backend.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddTenantPrivacy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                SET LOCAL lock_timeout = '5s';
                SET LOCAL statement_timeout = '25s';
                LOCK TABLE "Companies" IN EXCLUSIVE MODE;
                LOCK TABLE "Permissions", "Roles", "RolePermissions" IN SHARE ROW EXCLUSIVE MODE;
                """);

            migrationBuilder.CreateTable(
                name: "InternalNotificationReads",
                columns: table => new
                {
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    Key = table.Column<string>(type: "character varying(96)", maxLength: 96, nullable: false),
                    ReadAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_InternalNotificationReads", x => new { x.CompanyId, x.UserId, x.Key });
                    table.ForeignKey(
                        name: "FK_InternalNotificationReads_Companies_CompanyId",
                        column: x => x.CompanyId,
                        principalTable: "Companies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_InternalNotificationReads_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyLegalReleases",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Version = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Terms = table.Column<string>(type: "text", nullable: false),
                    ProcessingAgreement = table.Column<string>(type: "text", nullable: false),
                    Policy = table.Column<string>(type: "text", nullable: false),
                    ApprovalReference = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    PlatformUserId = table.Column<int>(type: "integer", nullable: false),
                    PublishedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyLegalReleases", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PrivacyLegalReleases_PlatformUsers_PlatformUserId",
                        column: x => x.PlatformUserId,
                        principalTable: "PlatformUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyNoticeDrafts",
                columns: table => new
                {
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    Revision = table.Column<Guid>(type: "uuid", nullable: false),
                    Fields = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyNoticeDrafts", x => x.CompanyId);
                    table.ForeignKey(
                        name: "FK_PrivacyNoticeDrafts_Companies_CompanyId",
                        column: x => x.CompanyId,
                        principalTable: "Companies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyNotices",
                columns: table => new
                {
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false),
                    PublishedByUserId = table.Column<int>(type: "integer", nullable: false),
                    DraftRevision = table.Column<Guid>(type: "uuid", nullable: false),
                    UsersText = table.Column<string>(type: "text", nullable: false),
                    BuyersText = table.Column<string>(type: "text", nullable: false),
                    PublishedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyNotices", x => new { x.CompanyId, x.Version });
                    table.ForeignKey(
                        name: "FK_PrivacyNotices_Companies_CompanyId",
                        column: x => x.CompanyId,
                        principalTable: "Companies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyNotices_Users_PublishedByUserId",
                        column: x => x.PublishedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyRepresentations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    VerifiedByPlatformUserId = table.Column<int>(type: "integer", nullable: false),
                    Reference = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    OwnOperation = table.Column<bool>(type: "boolean", nullable: false),
                    VerifiedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    HandoffSessionVersion = table.Column<long>(type: "bigint", nullable: true),
                    HandoffAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CustodyReference = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: true),
                    CustodyVerifiedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CustodyVerifiedByPlatformUserId = table.Column<int>(type: "integer", nullable: true),
                    RevokedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    RevokedByPlatformUserId = table.Column<int>(type: "integer", nullable: true),
                    ReissuedFromId = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyRepresentations", x => x.Id);
                    table.UniqueConstraint("AK_PrivacyRepresentations_CompanyId_UserId_Id", x => new { x.CompanyId, x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_PrivacyRepresentations_PrivacyRepresentations_CompanyId_Use~",
                        columns: x => new { x.CompanyId, x.UserId, x.ReissuedFromId },
                        principalTable: "PrivacyRepresentations",
                        principalColumns: new[] { "CompanyId", "UserId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyRepresentations_Companies_CompanyId",
                        column: x => x.CompanyId,
                        principalTable: "Companies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyRepresentations_PlatformUsers_CustodyVerifiedByPlatf~",
                        column: x => x.CustodyVerifiedByPlatformUserId,
                        principalTable: "PlatformUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyRepresentations_PlatformUsers_RevokedByPlatformUserId",
                        column: x => x.RevokedByPlatformUserId,
                        principalTable: "PlatformUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyRepresentations_PlatformUsers_VerifiedByPlatformUser~",
                        column: x => x.VerifiedByPlatformUserId,
                        principalTable: "PlatformUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyRepresentations_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyTenants",
                columns: table => new
                {
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    FirstActivationPending = table.Column<bool>(type: "boolean", nullable: false),
                    PublicNoticeId = table.Column<Guid>(type: "uuid", nullable: false),
                    RegularizationCommunicatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyTenants", x => x.CompanyId);
                    table.ForeignKey(
                        name: "FK_PrivacyTenants_Companies_CompanyId",
                        column: x => x.CompanyId,
                        principalTable: "Companies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyNoticeReceipts",
                columns: table => new
                {
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false),
                    ReceivedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyNoticeReceipts", x => new { x.CompanyId, x.UserId, x.Version });
                    table.ForeignKey(
                        name: "FK_PrivacyNoticeReceipts_PrivacyNotices_CompanyId_Version",
                        columns: x => new { x.CompanyId, x.Version },
                        principalTable: "PrivacyNotices",
                        principalColumns: new[] { "CompanyId", "Version" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyNoticeReceipts_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrivacyLegalEvidence",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CompanyId = table.Column<int>(type: "integer", nullable: false),
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    ReleaseId = table.Column<int>(type: "integer", nullable: false),
                    Kind = table.Column<string>(type: "character varying(18)", maxLength: 18, nullable: false),
                    RepresentationId = table.Column<int>(type: "integer", nullable: true),
                    RecordedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyLegalEvidence", x => x.Id);
                    table.CheckConstraint("CK_PrivacyLegalEvidence_Kind", "(\"Kind\" = 'PolicyReceived' AND \"RepresentationId\" IS NULL) OR (\"Kind\" IN ('TermsAccepted', 'DpaAccepted', 'EnrollmentReceipt') AND \"RepresentationId\" IS NOT NULL)");
                    table.ForeignKey(
                        name: "FK_PrivacyLegalEvidence_Companies_CompanyId",
                        column: x => x.CompanyId,
                        principalTable: "Companies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyLegalEvidence_PrivacyLegalReleases_ReleaseId",
                        column: x => x.ReleaseId,
                        principalTable: "PrivacyLegalReleases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyLegalEvidence_PrivacyRepresentations_CompanyId_UserI~",
                        columns: x => new { x.CompanyId, x.UserId, x.RepresentationId },
                        principalTable: "PrivacyRepresentations",
                        principalColumns: new[] { "CompanyId", "UserId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PrivacyLegalEvidence_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_InternalNotificationReads_UserId",
                table: "InternalNotificationReads",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalEvidence_CompanyId_UserId_ReleaseId",
                table: "PrivacyLegalEvidence",
                columns: new[] { "CompanyId", "UserId", "ReleaseId" },
                unique: true,
                filter: "\"RepresentationId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalEvidence_CompanyId_UserId_ReleaseId_Kind_Repres~",
                table: "PrivacyLegalEvidence",
                columns: new[] { "CompanyId", "UserId", "ReleaseId", "Kind", "RepresentationId" },
                unique: true,
                filter: "\"RepresentationId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalEvidence_CompanyId_UserId_RepresentationId",
                table: "PrivacyLegalEvidence",
                columns: new[] { "CompanyId", "UserId", "RepresentationId" });

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalEvidence_ReleaseId",
                table: "PrivacyLegalEvidence",
                column: "ReleaseId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalEvidence_UserId",
                table: "PrivacyLegalEvidence",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalReleases_PlatformUserId",
                table: "PrivacyLegalReleases",
                column: "PlatformUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyLegalReleases_Version",
                table: "PrivacyLegalReleases",
                column: "Version",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyNoticeReceipts_CompanyId_Version",
                table: "PrivacyNoticeReceipts",
                columns: new[] { "CompanyId", "Version" });

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyNoticeReceipts_UserId",
                table: "PrivacyNoticeReceipts",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyNotices_CompanyId_DraftRevision",
                table: "PrivacyNotices",
                columns: new[] { "CompanyId", "DraftRevision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyNotices_PublishedByUserId",
                table: "PrivacyNotices",
                column: "PublishedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyRepresentations_CompanyId",
                table: "PrivacyRepresentations",
                column: "CompanyId",
                unique: true,
                filter: "\"RevokedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyRepresentations_CustodyVerifiedByPlatformUserId",
                table: "PrivacyRepresentations",
                column: "CustodyVerifiedByPlatformUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyRepresentations_CompanyId_UserId_ReissuedFromId",
                table: "PrivacyRepresentations",
                columns: new[] { "CompanyId", "UserId", "ReissuedFromId" });

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyRepresentations_RevokedByPlatformUserId",
                table: "PrivacyRepresentations",
                column: "RevokedByPlatformUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyRepresentations_UserId",
                table: "PrivacyRepresentations",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyRepresentations_VerifiedByPlatformUserId",
                table: "PrivacyRepresentations",
                column: "VerifiedByPlatformUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyTenants_PublicNoticeId",
                table: "PrivacyTenants",
                column: "PublicNoticeId",
                unique: true);

            migrationBuilder.Sql("""
                INSERT INTO "Permissions" ("Code", "Description", "IsActive", "CreatedAt")
                VALUES ('PRIVACY_NOTICE_MANAGE', 'Gestionar y publicar avisos de privacidad', TRUE, now()),
                       ('PRIVACY_EVIDENCE_READ', 'Consultar constancias de privacidad', TRUE, now())
                ON CONFLICT ("Code") DO NOTHING;

                DO $privacy$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM "Permissions"
                        WHERE "Code" IN ('PRIVACY_NOTICE_MANAGE', 'PRIVACY_EVIDENCE_READ') AND NOT "IsActive"
                    ) THEN
                        RAISE EXCEPTION 'PRIVACY_PERMISSION_INACTIVE';
                    END IF;
                END $privacy$;

                WITH inserted AS (
                    INSERT INTO "RolePermissions" ("RoleId", "PermissionId")
                    SELECT r."Id", p."Id"
                    FROM "Roles" r CROSS JOIN "Permissions" p
                    WHERE r."Code" = 'ADMIN' AND p."Code" IN ('PRIVACY_NOTICE_MANAGE', 'PRIVACY_EVIDENCE_READ')
                    ON CONFLICT ("RoleId", "PermissionId") DO NOTHING
                    RETURNING "RoleId"
                )
                UPDATE "Roles" r SET "AuthorizationVersion" = r."AuthorizationVersion" + 1
                WHERE r."Id" IN (SELECT "RoleId" FROM inserted);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DO $$ BEGIN RAISE EXCEPTION 'TENANT_PRIVACY_EVIDENCE_DOWNGRADE_BLOCKED'; END $$;");
        }
    }
}
