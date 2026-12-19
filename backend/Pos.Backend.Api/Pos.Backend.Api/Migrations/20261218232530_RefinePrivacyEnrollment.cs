using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pos.Backend.Api.Migrations
{
    /// <inheritdoc />
    public partial class RefinePrivacyEnrollment : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_PlatformTenantEvents_Type",
                table: "PlatformTenantEvents");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PlatformTenantEvents_Type",
                table: "PlatformTenantEvents",
                sql: "(\"EventType\" = 'Provisioned' AND \"RequestId\" IS NOT NULL AND \"InitialAdminUserId\" IS NOT NULL AND \"ProvisioningSnapshot\" IS NOT NULL) OR (\"EventType\" IN ('Suspended', 'Reactivated', 'Activated', 'InitialAdminCredentialReissued') AND \"RequestId\" IS NULL AND \"InitialAdminUserId\" IS NULL AND \"ProvisioningSnapshot\" IS NULL AND \"Reason\" IS NOT NULL AND length(trim(\"Reason\")) > 0)");

            migrationBuilder.CreateTable(
                name: "PrivacyContractualIdentities",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrivacyContractualIdentities", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_PrivacyContractualIdentities_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddColumn<int>(
                name: "InitialAdminId",
                table: "PrivacyTenants",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "InitialAdminPasswordVersion",
                table: "PrivacyTenants",
                type: "bigint",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DpaExemptionReference",
                table: "PrivacyRepresentations",
                type: "character varying(240)",
                maxLength: 240,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "VerifyDeliveryAtActivation",
                table: "PrivacyRepresentations",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_PrivacyTenants_InitialAdminId",
                table: "PrivacyTenants",
                column: "InitialAdminId");

            migrationBuilder.AddForeignKey(
                name: "FK_PrivacyTenants_Users_InitialAdminId",
                table: "PrivacyTenants",
                column: "InitialAdminId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_PrivacyTenants_Users_InitialAdminId",
                table: "PrivacyTenants");

            migrationBuilder.DropIndex(
                name: "IX_PrivacyTenants_InitialAdminId",
                table: "PrivacyTenants");

            migrationBuilder.DropTable(name: "PrivacyContractualIdentities");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PlatformTenantEvents_Type",
                table: "PlatformTenantEvents");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PlatformTenantEvents_Type",
                table: "PlatformTenantEvents",
                sql: "(\"EventType\" = 'Provisioned' AND \"RequestId\" IS NOT NULL AND \"InitialAdminUserId\" IS NOT NULL AND \"ProvisioningSnapshot\" IS NOT NULL) OR (\"EventType\" IN ('Suspended', 'Reactivated') AND \"RequestId\" IS NULL AND \"InitialAdminUserId\" IS NULL AND \"ProvisioningSnapshot\" IS NULL AND \"Reason\" IS NOT NULL AND length(trim(\"Reason\")) > 0)");

            migrationBuilder.DropColumn(
                name: "InitialAdminId",
                table: "PrivacyTenants");

            migrationBuilder.DropColumn(
                name: "InitialAdminPasswordVersion",
                table: "PrivacyTenants");

            migrationBuilder.DropColumn(
                name: "DpaExemptionReference",
                table: "PrivacyRepresentations");

            migrationBuilder.DropColumn(
                name: "VerifyDeliveryAtActivation",
                table: "PrivacyRepresentations");
        }
    }
}
