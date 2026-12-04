using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pos.Backend.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddAutomaticInvoiceEmailOutbox : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<int>(
                name: "CreatedByUserId",
                table: "SaleInvoiceEmailDeliveries",
                type: "integer",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "integer");

            migrationBuilder.AddColumn<int>(
                name: "AttemptCount",
                table: "SaleInvoiceEmailDeliveries",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "AuthorizationAttemptId",
                table: "SaleInvoiceEmailDeliveries",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "AutomaticPolicyRevision",
                table: "SaleInvoiceEmailDeliveries",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ManualRequestId",
                table: "SaleInvoiceEmailDeliveries",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "ManualPayloadHash",
                table: "SaleInvoiceEmailDeliveries",
                type: "bytea",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "NextAttemptAt",
                table: "SaleInvoiceEmailDeliveries",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SendExpiresAt",
                table: "SaleInvoiceEmailDeliveries",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "AutomaticInvoiceEmailRevision",
                table: "CompanyEmailSettings",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_InvoiceEmail_ManualRequest",
                table: "SaleInvoiceEmailDeliveries",
                columns: new[] { "SaleId", "CreatedByUserId", "ManualRequestId" },
                unique: true,
                filter: "\"ManualRequestId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_InvoiceEmail_OneAutomatic",
                table: "SaleInvoiceEmailDeliveries",
                column: "SaleId",
                unique: true,
                filter: "\"AuthorizationAttemptId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_InvoiceEmail_OneSending",
                table: "SaleInvoiceEmailDeliveries",
                column: "SaleId",
                unique: true,
                filter: "\"SaleId\" IS NOT NULL AND \"Status\" = 'Sending'");

            migrationBuilder.CreateIndex(
                name: "IX_InvoiceEmail_Queued",
                table: "SaleInvoiceEmailDeliveries",
                columns: new[] { "NextAttemptAt", "Id" },
                filter: "\"Status\" = 'Queued' AND \"AuthorizationAttemptId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_InvoiceEmail_Sending",
                table: "SaleInvoiceEmailDeliveries",
                columns: new[] { "SendExpiresAt", "Id" },
                filter: "\"Status\" = 'Sending' AND \"SaleId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_SaleInvoiceEmailDeliveries_AuthorizationAttemptId",
                table: "SaleInvoiceEmailDeliveries",
                column: "AuthorizationAttemptId");

            migrationBuilder.AddForeignKey(
                name: "FK_SaleInvoiceEmailDeliveries_SriSubmissionAttempts_Authorizat~",
                table: "SaleInvoiceEmailDeliveries",
                column: "AuthorizationAttemptId",
                principalTable: "SriSubmissionAttempts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                LOCK TABLE "CompanyEmailSettings", "SaleInvoiceEmailDeliveries" IN ACCESS EXCLUSIVE MODE;
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM "CompanyEmailSettings" WHERE "AutomaticInvoiceEmailRevision" IS NOT NULL)
                        OR EXISTS (
                            SELECT 1 FROM "SaleInvoiceEmailDeliveries"
                            WHERE "ManualRequestId" IS NOT NULL OR "ManualPayloadHash" IS NOT NULL OR "AuthorizationAttemptId" IS NOT NULL
                                OR "AutomaticPolicyRevision" IS NOT NULL OR "AttemptCount" > 0
                                OR "NextAttemptAt" IS NOT NULL OR "SendExpiresAt" IS NOT NULL
                                OR "CreatedByUserId" IS NULL OR "Status" IN ('Queued', 'Sending', 'Uncertain', 'Skipped')
                        )
                    THEN
                        RAISE EXCEPTION 'DEV532_INVOICE_EMAIL_ROLLBACK_UNSAFE';
                    END IF;
                END $$;
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_SaleInvoiceEmailDeliveries_SriSubmissionAttempts_Authorizat~",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropIndex(
                name: "IX_InvoiceEmail_ManualRequest",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropIndex(
                name: "IX_InvoiceEmail_OneAutomatic",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropIndex(
                name: "IX_InvoiceEmail_OneSending",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropIndex(
                name: "IX_InvoiceEmail_Queued",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropIndex(
                name: "IX_InvoiceEmail_Sending",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropIndex(
                name: "IX_SaleInvoiceEmailDeliveries_AuthorizationAttemptId",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "AttemptCount",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "AuthorizationAttemptId",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "AutomaticPolicyRevision",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "ManualRequestId",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "ManualPayloadHash",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "NextAttemptAt",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "SendExpiresAt",
                table: "SaleInvoiceEmailDeliveries");

            migrationBuilder.DropColumn(
                name: "AutomaticInvoiceEmailRevision",
                table: "CompanyEmailSettings");

            migrationBuilder.AlterColumn<int>(
                name: "CreatedByUserId",
                table: "SaleInvoiceEmailDeliveries",
                type: "integer",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);
        }
    }
}
