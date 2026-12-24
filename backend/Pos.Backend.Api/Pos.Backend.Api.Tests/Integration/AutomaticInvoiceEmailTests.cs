using System.Collections.Concurrent;
using System.Text;
using System.Xml.Linq;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Enums;
using Pos.Backend.Api.Core.Models;
using Pos.Backend.Api.Core.Services;
using Pos.Backend.Api.Infrastructure.Data;
using Pos.Backend.Api.Infrastructure.Services;
using Pos.Backend.Api.Tests.Infrastructure;
using Xunit.Abstractions;

namespace Pos.Backend.Api.Tests.Integration;

[Collection(PostgresIntegrationCollection.Name)]
public sealed class AutomaticInvoiceEmailTests(PostgresDatabaseFixture database, ITestOutputHelper output) : IAsyncLifetime
{
    private const string BuyerEmail = "original@example.test";
    private const string AlternateEmail = "alternate@example.test";
    private readonly FakeSmtp _smtp = new();

    public Task InitializeAsync() => database.ResetDataAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Smoke_opt_in_late_authorization_attachments_and_uncertainty()
    {
        var f = await SetupAsync();
        var smtp = new SyntheticInvoiceSmtp();
        _smtp.OnInvoice = (message, ct) => smtp.SendAsync(message, ct: ct);
        Assert.False(await SetPolicyAsync(f, null));
        var historical = await SellAsync(f);
        await AuthorizeAsync(f, historical);
        var eligible = await SellAsync(f);
        await StageForAuthorizationAsync(f);
        f.Transport.Authorization = _ => Task.FromResult(new SriAuthorizationResponse { Estado = "PENDIENTE" });
        await CheckAutomaticAsync(f, eligible);

        Assert.True(await SetPolicyAsync(f, true));
        Assert.True(await SetPolicyAsync(f, null)); // Legacy settings clients do not clear explicit opt-in.
        await using (var db = database.CreateDbContext())
        {
            Assert.Empty(await db.SaleInvoiceEmailDeliveries.ToListAsync());
            var customer = await db.Customers.SingleAsync(c => c.Id == eligible.CustomerId);
            customer.Email = AlternateEmail;
            await db.SaveChangesAsync();
        }

        f.Transport.Authorization = _ => Task.FromResult(Authorized(f, eligible));
        await CheckAutomaticAsync(f, eligible);
        var pending = await DeliveryAsync(eligible);
        Assert.Null(pending.CreatedByUserId);
        Assert.Equal("Queued", pending.Status);
        Assert.Equal(BuyerEmail, pending.ToEmail);
        await Task.WhenAll(ProcessAsync(f, pending.Id), ProcessAsync(f, pending.Id));
        await ProcessAsync(f, pending.Id);
        var accepted = Assert.Single(_smtp.Messages);
        Assert.Equal(f.Tenant.CompanyId, accepted.CompanyId);
        Assert.Equal(BuyerEmail, accepted.Message.To);
        var attachments = accepted.Message.Attachments;
        Assert.Equal(2, attachments.Count);
        var xml = XDocument.Parse(Encoding.UTF8.GetString(attachments[0].Bytes));
        Assert.Equal("application/xml", attachments[0].ContentType);
        Assert.Equal("AUTORIZADO", xml.Root!.Element("estado")!.Value);
        Assert.Equal(f.Transport.SignedXml, xml.Root!.Element("comprobante")!.Value);
        Assert.Equal("application/pdf", attachments[1].ContentType);
        Assert.StartsWith("%PDF-", Encoding.ASCII.GetString(attachments[1].Bytes[..5]));
        Assert.Equal("Succeeded", (await DeliveryAsync(eligible)).Status);
        Assert.Equal(1, smtp.DataCommands);
        Assert.Equal(1, smtp.CompletedBodies);
        Assert.Equal(1, smtp.Acknowledged);
        output.WriteLine("PASS: opt-in OFF did not backfill; late authorization: DATA=1, ACK=1, XML and RIDE verified.");

        var uncertain = await SellAsync(f);
        await AuthorizeAsync(f, uncertain);
        _smtp.OnInvoice = (message, ct) => smtp.SendAsync(message, finalReply: null, ct: ct);
        var second = await DeliveryAsync(uncertain);
        await ProcessAsync(f, second.Id);
        await ProcessAsync(f, second.Id);
        Assert.Equal("Uncertain", (await DeliveryAsync(uncertain)).Status);
        await using var manualDb = database.CreateDbContext();
        var manual = Service(f, manualDb, f.Admin);
        var view = Assert.Single(await manual.GetDeliveriesAsync(uncertain.Id));
        Assert.Null(view.ErrorMessage);
        Assert.Equal("SALE_INVOICE_EMAIL_UNCERTAIN", view.ErrorCode);
        await ConflictAsync("SALE_INVOICE_EMAIL_UNCERTAIN", () => manual.SendAuthorizedInvoiceEmailAsync(uncertain.Id, Manual()));
        Assert.Equal(2, _smtp.Messages.Count);
        Assert.Equal(2, smtp.DataCommands);
        Assert.Equal(2, smtp.CompletedBodies);
        Assert.Equal(1, smtp.Acknowledged);
        output.WriteLine("PASS: no final reply after second body; DATA still 2 and ACK still 1 after auto and manual recovery.");
    }

    [Fact]
    public async Task Manual_claim_suppresses_automatic_without_claiming_automatic_recipient_and_request_replays()
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        var sale = await SellAsync(f);
        await AuthorizeAsync(f, sale);
        var automatic = await DeliveryAsync(sale);
        var entered = new AsyncTestSignal();
        var finish = new AsyncTestSignal();
        _smtp.Result = async ct => { entered.Set(); await finish.WaitAsync(ct); };

        var request = Manual();
        request.CcEmail = "copy@example.test";
        request.Subject = "Synthetic subject";
        request.Message = "Synthetic body";
        await using var db = database.CreateDbContext();
        var manual = Service(f, db, f.Admin);
        var command = manual.SendAuthorizedInvoiceEmailAsync(sale.Id, request);
        try
        {
            await entered.WaitAsync();
            await ProcessAsync(f, automatic.Id);
            await using var duplicateDb = database.CreateDbContext();
            var duplicate = Service(f, duplicateDb, f.Admin);
            await ConflictAsync("SALE_INVOICE_EMAIL_BUSY", () => duplicate.SendAuthorizedInvoiceEmailAsync(sale.Id, request));
            Assert.Single(_smtp.Messages);
        }
        finally { finish.Set(); }
        var sent = await command;
        await using var replayDb = database.CreateDbContext();
        var replay = Service(f, replayDb, f.Admin);
        var normalized = new SendSaleInvoiceEmailRequestDto
        {
            RequestId = request.RequestId, ToEmail = $" {request.ToEmail} ", CcEmail = $" {request.CcEmail} ",
            Subject = $" {request.Subject} ", Message = $" {request.Message} "
        };
        var replayed = await replay.SendAuthorizedInvoiceEmailAsync(sale.Id, normalized);
        Assert.Equal(sent.SentAt, replayed.SentAt);
        Assert.Equal(AlternateEmail, replayed.ToEmail);
        foreach (var mismatch in new[]
        {
            new SendSaleInvoiceEmailRequestDto { ToEmail = BuyerEmail, CcEmail = request.CcEmail, Subject = request.Subject, Message = request.Message },
            new SendSaleInvoiceEmailRequestDto { ToEmail = request.ToEmail, Subject = request.Subject, Message = request.Message },
            new SendSaleInvoiceEmailRequestDto { ToEmail = request.ToEmail, CcEmail = request.CcEmail, Message = request.Message },
            new SendSaleInvoiceEmailRequestDto { ToEmail = request.ToEmail, CcEmail = request.CcEmail, Subject = request.Subject }
        })
        {
            mismatch.RequestId = request.RequestId;
            mismatch.ConfirmResend = true;
            await ConflictAsync("SALE_INVOICE_EMAIL_REQUEST_MISMATCH",
                () => replay.SendAuthorizedInvoiceEmailAsync(sale.Id, mismatch));
        }
        Assert.Single(_smtp.Messages);
        await ConflictAsync("SALE_INVOICE_EMAIL_CONFIRM_RESEND", () => replay.SendAuthorizedInvoiceEmailAsync(sale.Id, Manual()));
        var repeat = Manual();
        repeat.ConfirmResend = true;
        await replay.SendAuthorizedInvoiceEmailAsync(sale.Id, repeat);
        Assert.Equal(2, _smtp.Messages.Count);
        Assert.All(_smtp.Messages, m => Assert.Equal(AlternateEmail, m.Message.To));
        var deliveries = await replay.GetDeliveriesAsync(sale.Id);
        var skipped = Assert.Single(deliveries, d => d.IsAutomatic);
        Assert.Equal(BuyerEmail, skipped.ToEmail);
        Assert.Equal("Skipped", skipped.Status);
        Assert.Null(skipped.SentAt);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Restart_after_acceptance_before_durable_outcome_never_retries(bool manual)
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        var sale = await SellAsync(f);
        await AuthorizeAsync(f, sale);
        var original = await DeliveryAsync(sale);
        await using (var first = database.CreateDbContext(new LoseAcceptedSave()))
        {
            if (manual)
                await ConflictAsync("SALE_INVOICE_EMAIL_UNCERTAIN",
                    () => Service(f, first, f.Admin).SendAuthorizedInvoiceEmailAsync(sale.Id, Manual()));
            else
                await Service(f, first).ProcessAsync(original.Id, default);
        }

        Assert.Single(_smtp.Messages);
        int sending;
        await using (var db = database.CreateDbContext())
        {
            sending = await db.SaleInvoiceEmailDeliveries.Where(d => d.SaleId == sale.Id && d.Status == "Sending")
                .Select(d => d.Id).SingleAsync();
            await db.SaleInvoiceEmailDeliveries.Where(d => d.Id == sending)
                .ExecuteUpdateAsync(s => s.SetProperty(d => d.SendExpiresAt, DateTime.UtcNow.AddSeconds(-1)));
        }
        await using (var restarted = database.CreateDbContext())
        {
            var worker = Service(f, restarted);
            Assert.Contains(sending, await worker.FindDueAsync(default));
            await worker.ProcessAsync(sending, default);
            Assert.Equal("Uncertain", (await restarted.SaleInvoiceEmailDeliveries.AsNoTracking().SingleAsync(d => d.Id == sending)).Status);
        }
        Assert.Equal(manual ? "Skipped" : "Uncertain", (await DeliveryAsync(sale)).Status);
        await ProcessAsync(f, original.Id);
        Assert.Single(_smtp.Messages);
    }

    [Fact]
    public async Task Concurrent_sender_change_cannot_be_certified_by_an_old_smtp_test()
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        var reached = new AsyncTestSignal();
        var resume = new AsyncTestSignal();
        _smtp.Result = async ct => { reached.Set(); await resume.WaitAsync(ct); };
        await using var testDb = database.CreateDbContext();
        var actor = new StaticOperationalContextAccessor(f.Admin);
        var testing = Settings(f, testDb, actor).SendTestAsync(new() { ToEmail = BuyerEmail });
        try
        {
            await reached.WaitAsync();
            await using var edit = database.CreateDbContext();
            await Settings(f, edit, actor).UpdateAsync(new()
            {
                IsEnabled = true, SmtpHost = "changed.example.test", FromEmail = "sender@example.test"
            });
        }
        finally { resume.Set(); }
        Assert.False((await testing).Success);
        var settings = await testDb.CompanyEmailSettings.AsNoTracking().SingleAsync();
        Assert.Equal("changed.example.test", settings.SmtpHost);
        Assert.Null(settings.LastTestSucceeded);
    }

    [Fact]
    public async Task Update_test_and_resolve_sender_in_one_context_use_durable_probe_result()
    {
        var f = await SetupAsync();
        await using var db = database.CreateDbContext();
        var service = Settings(f, db, new StaticOperationalContextAccessor(f.Admin));
        var saved = await service.UpdateAsync(new()
        {
            IsEnabled = true, SmtpHost = "one-context.example.test", FromEmail = "sender@example.test",
            SmtpPassword = "synthetic-only"
        });
        Assert.Null(saved.LastTestSucceeded);
        Assert.True((await service.SendTestAsync(new() { ToEmail = BuyerEmail })).Success);
        Assert.True((await service.GetConfiguredSenderSettingsAsync()).Settings.LastTestSucceeded);

        var edited = await service.UpdateAsync(new()
        {
            IsEnabled = true, SmtpHost = "one-context-changed.example.test", FromEmail = "sender@example.test"
        });
        Assert.Null(edited.LastTestSucceeded);
        await ConflictAsync("COMPANY_EMAIL_NOT_TESTED", () => service.GetConfiguredSenderSettingsAsync());
        Assert.Single(_smtp.Messages);
    }

    [Fact]
    public async Task Sender_change_invalidates_a_test_that_commits_before_the_edit_takes_its_lock()
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        await using var probeDb = database.CreateDbContext();
        await probeDb.CompanyEmailSettings.ExecuteUpdateAsync(s => s.SetProperty(x => x.LastTestSucceeded, (bool?)null));
        var actor = new StaticOperationalContextAccessor(f.Admin);
        var editingReached = new AsyncTestSignal();
        var resumeEdit = new AsyncTestSignal();
        await using var editDb = database.CreateDbContext(SqlCommandGateInterceptor.WaitBefore(
            sql => sql.Contains("FROM \"CompanyEmailSettings\"") && sql.Contains("FOR UPDATE"),
            resumeEdit, _ => editingReached.Set()));
        var editing = Settings(f, editDb, actor).UpdateAsync(new()
        {
            IsEnabled = true, SmtpHost = "reverse-order.example.test", FromEmail = "sender@example.test"
        });
        try
        {
            await editingReached.WaitAsync();
            Assert.True((await Settings(f, probeDb, actor).SendTestAsync(new() { ToEmail = BuyerEmail })).Success);
            Assert.True((await probeDb.CompanyEmailSettings.AsNoTracking().SingleAsync()).LastTestSucceeded);
        }
        finally
        {
            resumeEdit.Set();
            await editing;
        }
        await using var verify = database.CreateDbContext();
        var settings = await verify.CompanyEmailSettings.SingleAsync();
        Assert.Equal("reverse-order.example.test", settings.SmtpHost);
        Assert.Null(settings.LastTestedAt);
        Assert.Null(settings.LastTestSucceeded);
        Assert.Null(settings.LastTestMessage);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Fiscal_commit_reads_visible_opt_in_without_waiting_for_locked_smtp_settings(bool visibleOn)
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, visibleOn);
        var sale = await SellAsync(f);
        await StageForAuthorizationAsync(f);
        f.Transport.Authorization = _ => Task.FromResult(Authorized(f, sale));
        await using var edit = database.CreateDbContext();
        var visibleRevision = await edit.CompanyEmailSettings
            .Select(s => s.AutomaticInvoiceEmailRevision).SingleAsync();

        await using var tx = await edit.Database.BeginTransactionAsync();
        var uncommittedRevision = visibleOn ? (Guid?)null : Guid.NewGuid();
        await edit.CompanyEmailSettings.Where(s => s.CompanyId == f.Tenant.CompanyId)
            .ExecuteUpdateAsync(u => u.SetProperty(s => s.AutomaticInvoiceEmailRevision, uncommittedRevision));

        var authorization = CheckAutomaticAsync(f, sale);
        int? deliveryId = null;
        try
        {
            await authorization.WaitAsync(TimeSpan.FromSeconds(10));
            await using var read = database.CreateDbContext();
            Assert.Equal(SaleDocumentStatus.Authorized, (await read.Sales.AsNoTracking().SingleAsync()).DocumentStatus);
            var delivery = await read.SaleInvoiceEmailDeliveries.AsNoTracking().SingleOrDefaultAsync(d => d.SaleId == sale.Id);
            if (visibleOn)
            {
                Assert.NotNull(delivery);
                Assert.Equal(visibleRevision, delivery.AutomaticPolicyRevision);
                deliveryId = delivery.Id;
            }
            else
            {
                Assert.Null(delivery);
            }
        }
        finally
        {
            await tx.CommitAsync();
            await authorization;
        }
        if (deliveryId.HasValue)
        {
            await ProcessAsync(f, deliveryId.Value);
            Assert.Equal("SALE_INVOICE_EMAIL_POLICY_REVOKED", (await DeliveryAsync(sale)).ErrorCode);
        }
        else
        {
            await using var read = database.CreateDbContext();
            Assert.Empty(await read.SaleInvoiceEmailDeliveries.ToListAsync());
        }
        Assert.Empty(_smtp.Messages);
    }

    [Fact]
    public async Task Off_on_between_queue_scan_and_admission_never_revives_old_job()
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        var sale = await SellAsync(f);
        await AuthorizeAsync(f, sale);
        var pending = await DeliveryAsync(sale);
        var reached = new AsyncTestSignal();
        var resume = new AsyncTestSignal();
        await using var workerDb = database.CreateDbContext(SqlCommandGateInterceptor.WaitBefore(
            sql => sql.Contains("FROM \"CompanyEmailSettings\"") && sql.Contains("FOR SHARE"), resume, _ => reached.Set()));
        var worker = Service(f, workerDb);
        Assert.Equal(pending.Id, Assert.Single(await worker.FindDueAsync(default)));
        var processing = worker.ProcessAsync(pending.Id, default);
        try
        {
            await reached.WaitAsync();
            Assert.False(await SetPolicyAsync(f, false));
            Assert.True(await SetPolicyAsync(f, true));
        }
        finally { resume.Set(); }
        await processing;
        Assert.Empty(_smtp.Messages);
        Assert.Equal("SALE_INVOICE_EMAIL_POLICY_REVOKED", (await DeliveryAsync(sale)).ErrorCode);
    }

    [Fact]
    public async Task Known_temporary_rejections_retry_with_bounded_backoff_and_no_raw_errors()
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        var sale = await SellAsync(f);
        await AuthorizeAsync(f, sale);
        var pending = await DeliveryAsync(sale);
        var smtp = new SyntheticInvoiceSmtp();
        _smtp.OnInvoice = (message, ct) => smtp.SendAsync(message, dataRejection: "451 synthetic quota before body", ct: ct);
        foreach (var expected in new[] { 1, 2, 3 })
        {
            await ProcessAsync(f, pending.Id);
            var row = await DeliveryAsync(sale);
            Assert.Equal(expected, row.AttemptCount);
            Assert.Null(row.ErrorMessage);
            if (expected < 3)
            {
                Assert.Equal("Queued", row.Status);
                Assert.True(row.NextAttemptAt > DateTime.UtcNow.AddMinutes(expected == 1 ? 4 : 29));
                await ProcessAsync(f, pending.Id);
                Assert.Equal(expected, _smtp.Messages.Count);
                await using var db = database.CreateDbContext();
                await db.SaleInvoiceEmailDeliveries.Where(d => d.Id == row.Id)
                    .ExecuteUpdateAsync(s => s.SetProperty(d => d.NextAttemptAt, DateTime.UtcNow.AddSeconds(-1)));
            }
            else
            {
                Assert.Equal("Failed", row.Status);
                Assert.Equal("SALE_INVOICE_EMAIL_ATTEMPTS_EXHAUSTED", row.ErrorCode);
            }
        }
        Assert.Equal(3, _smtp.Messages.Count);
        Assert.Equal(3, smtp.DataCommands);
        Assert.Equal(0, smtp.CompletedBodies);
        Assert.Equal(0, smtp.Acknowledged);
    }

    [Fact]
    public async Task Migration_preserves_legacy_history_and_refuses_to_remove_new_evidence()
    {
        const string previous = "20261127230320_AddExtraordinaryInvoiceReception";
        await using var baseline = await database.UseMigrationBaselineAsync(previous);
        var f = await SetupAsync();
        var sale = await SellAsync(f);
        await using var db = database.CreateDbContext();
        await db.Database.ExecuteSqlInterpolatedAsync($@"
            INSERT INTO ""CompanyEmailSettings""
                (""CompanyId"", ""SmtpPort"", ""EncryptionMode"", ""IsEnabled"", ""CreatedAt"", ""UpdatedAt"")
            VALUES ({f.Tenant.CompanyId}, 587, 'StartTls', true, clock_timestamp(), clock_timestamp());
            INSERT INTO ""SaleInvoiceEmailDeliveries""
                (""SaleId"", ""CompanyId"", ""EstablishmentId"", ""EmissionPointId"", ""ToEmail"", ""Status"",
                 ""Subject"", ""CreatedByUserId"", ""CreatedAt"", ""ErrorCode"", ""ErrorMessage"")
            VALUES ({sale.Id}, {f.Tenant.CompanyId}, {f.Tenant.EstablishmentId}, {f.Tenant.EmissionPointId},
                {BuyerEmail}, 'Failed', 'Synthetic legacy', {f.Admin.UserId}, clock_timestamp(),
                'SALE_INVOICE_EMAIL_SEND_FAILED', 'Never disclose this legacy error');");
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261204210001_AddAutomaticInvoiceEmailOutbox");
        var settings = await db.CompanyEmailSettings.AsNoTracking().SingleAsync();
        Assert.Null(settings.AutomaticInvoiceEmailRevision);
        Assert.True(settings.IsEnabled);
        var legacy = await db.SaleInvoiceEmailDeliveries.AsNoTracking().SingleAsync();
        Assert.Equal(f.Admin.UserId, legacy.CreatedByUserId);
        Assert.Equal("Never disclose this legacy error", legacy.ErrorMessage);
        Assert.Null(Assert.Single(await Service(f, db, f.Admin).GetDeliveriesAsync(sale.Id)).ErrorMessage);

        await db.CompanyEmailSettings.ExecuteUpdateAsync(s => s.SetProperty(x => x.AutomaticInvoiceEmailRevision, Guid.NewGuid()));
        await AssertGuardAsync();
        await db.CompanyEmailSettings.ExecuteUpdateAsync(s => s.SetProperty(x => x.AutomaticInvoiceEmailRevision, (Guid?)null));
        await db.SaleInvoiceEmailDeliveries.ExecuteUpdateAsync(s => s.SetProperty(x => x.AttemptCount, 1));
        await AssertGuardAsync();
        Assert.Equal(1, (await db.SaleInvoiceEmailDeliveries.AsNoTracking().SingleAsync()).AttemptCount);

        async Task AssertGuardAsync()
        {
            var error = await Assert.ThrowsAsync<PostgresException>(() => migrator.MigrateAsync(previous));
            Assert.Contains("DEV532_INVOICE_EMAIL_ROLLBACK_UNSAFE", error.MessageText);
        }
    }

    [Theory]
    [InlineData("missing", "SALE_INVOICE_EMAIL_RECIPIENT_UNAVAILABLE")]
    [InlineData("sender", "SALE_INVOICE_EMAIL_SENDER_UNAVAILABLE")]
    [InlineData("tenant", "SALE_INVOICE_EMAIL_IDENTITY_CHANGED")]
    [InlineData("xml", "SRI_AUTHORIZED_XML_NOT_AVAILABLE")]
    public async Task Incidents_are_tenant_scoped_and_never_change_authorization(string scenario, string safeCode)
    {
        var f = await SetupAsync();
        await SetPolicyAsync(f, true);
        var sale = await SellAsync(f, scenario != "missing");
        await AuthorizeAsync(f, sale);
        var delivery = await DeliveryAsync(sale);

        var other = await TestDataBuilder.CreateTenantAsync(database, "other-email-tenant", 913, 1m);
        await using var db = database.CreateDbContext();
        var unauthorized = Service(f, db, other.OperationalContext);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => unauthorized.GetDeliveriesAsync(sale.Id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => unauthorized.SendAuthorizedInvoiceEmailAsync(sale.Id, Manual()));
        if (scenario == "sender")
            await db.CompanyEmailSettings.ExecuteUpdateAsync(s => s.SetProperty(x => x.LastTestSucceeded, (bool?)false));
        if (scenario == "tenant")
            await db.CompanyEmailSettings.Where(x => x.CompanyId == f.Tenant.CompanyId).ExecuteUpdateAsync(s => s.SetProperty(x => x.CompanyId, other.CompanyId));
        if (scenario == "tenant")
            await db.Companies.Where(x => x.Id == f.Tenant.CompanyId).ExecuteUpdateAsync(s => s.SetProperty(x => x.IsActive, false));
        if (scenario == "xml")
        {
            var altered = f.Transport.SignedXml!.Replace("Synthetic email buyer", "Different buyer name", StringComparison.Ordinal);
            Assert.NotEqual(f.Transport.SignedXml, altered);
            var misleading = Authorized(f, sale, altered).RawResponseXml;
            await db.SriSubmissionAttempts.Where(a => a.Id == delivery.AuthorizationAttemptId)
                .ExecuteUpdateAsync(s => s.SetProperty(a => a.ResponseXml, misleading));
        }

        await ProcessAsync(f, delivery.Id);
        Assert.Empty(_smtp.Messages);
        Assert.Equal(safeCode, (await DeliveryAsync(sale)).ErrorCode);
        Assert.Equal(SaleDocumentStatus.Authorized, (await db.Sales.AsNoTracking().SingleAsync()).DocumentStatus);
    }

    private async Task<AutonomousIssuingFixture> SetupAsync()
    {
        var f = new AutonomousIssuingFixture(database);
        await f.InitializeAsync("invoice-email", 912);
        return f;
    }

    private async Task<bool> SetPolicyAsync(AutonomousIssuingFixture f, bool? optIn)
    {
        await using var db = database.CreateDbContext();
        var settings = Settings(f, db, new StaticOperationalContextAccessor(f.Admin));
        var first = !await db.CompanyEmailSettings.AnyAsync();
        var result = await settings.UpdateAsync(new()
        {
            IsEnabled = true, AutomaticInvoiceEmailEnabled = optIn, SmtpHost = "smtp.example.test",
            FromEmail = "sender@example.test", SmtpPassword = first ? "synthetic-only" : null
        });
        if (first)
            await db.CompanyEmailSettings.ExecuteUpdateAsync(s => s.SetProperty(x => x.LastTestSucceeded, (bool?)true));
        return result.AutomaticInvoiceEmailEnabled;
    }

    private async Task<SaleDto> SellAsync(AutonomousIssuingFixture f, bool email = true)
    {
        var request = f.Request();
        if (email)
        {
            await using var db = database.CreateDbContext();
            var customer = await db.Customers.FirstOrDefaultAsync(c => c.CompanyId == f.Tenant.CompanyId);
            if (customer is null)
            {
                customer = new Customer
                {
                    CompanyId = f.Tenant.CompanyId, Name = "Synthetic email buyer", IdentificationType = "06",
                    Identification = "SYNTH190", Email = BuyerEmail, IsActive = true, CreatedAt = DateTime.UtcNow
                };
                db.Customers.Add(customer);
                await db.SaveChangesAsync();
            }
            request.CustomerId = customer.Id;
        }
        return await f.SellAsync(request);
    }

    private static async Task StageForAuthorizationAsync(AutonomousIssuingFixture f)
    {
        await f.ProcessNextAsync(); // sign
        await f.ProcessNextAsync(); // receive
    }

    private static async Task CheckAutomaticAsync(AutonomousIssuingFixture f, SaleDto sale)
    {
        await f.DueAsync(sale.Id);
        await f.ProcessNextAsync();
    }

    private static async Task AuthorizeAsync(AutonomousIssuingFixture f, SaleDto sale)
    {
        await StageForAuthorizationAsync(f);
        f.Transport.Authorization = _ => Task.FromResult(Authorized(f, sale));
        await CheckAutomaticAsync(f, sale);
    }

    private static SriAuthorizationResponse Authorized(AutonomousIssuingFixture f, SaleDto sale, string? xml = null)
    {
        var signed = xml ?? f.Transport.SignedXml!;
        return new SriAuthorizationResponse
        {
            Estado = "AUTORIZADO", AuthorizationNumber = sale.AccessKey, AuthorizationDate = DateTime.UtcNow,
            ConsultedAccessKey = sale.AccessKey, HasSingleAuthorizationRecord = true,
            AuthorizationEnvironment = "PRUEBAS", AuthorizedXml = signed,
            RawResponseXml = new XElement("autorizacion", new XElement("estado", "AUTORIZADO"),
                new XElement("numeroAutorizacion", sale.AccessKey), new XElement("ambiente", "PRUEBAS"),
                new XElement("comprobante", new XCData(signed))).ToString(SaveOptions.DisableFormatting)
        };
    }

    private async Task<SaleInvoiceEmailDelivery> DeliveryAsync(SaleDto sale)
    {
        await using var db = database.CreateDbContext();
        return await db.SaleInvoiceEmailDeliveries.SingleAsync(d => d.SaleId == sale.Id && d.AuthorizationAttemptId != null);
    }

    private async Task ProcessAsync(AutonomousIssuingFixture f, int id)
    {
        await using var db = database.CreateDbContext();
        await Service(f, db).ProcessAsync(id, default);
    }

    private CompanyEmailSettingsService Settings(AutonomousIssuingFixture f, PosDbContext db, IOperationalContextAccessor accessor)
        => new(db, accessor, _smtp, f.Protection, NullLogger<CompanyEmailSettingsService>.Instance);

    private SaleInvoiceEmailService Service(AutonomousIssuingFixture f, PosDbContext db, OperationalContext? actor = null)
    {
        IOperationalContextAccessor accessor = actor is null ? new NoHttpContext() : new StaticOperationalContextAccessor(actor);
        var sri = new SriSubmissionService(db, accessor, f.Transport, null!, new SriInvoiceXmlValidator(), f.Options,
            NullLogger<SriSubmissionService>.Instance, new ElectronicIssuingCoordinator(db, f.Options));
        var pdf = new SriRidePdfService(sri, null!, NullLogger<SriRidePdfService>.Instance);
        return new SaleInvoiceEmailService(db, accessor, sri, pdf, Settings(f, db, accessor), _smtp,
            NullLogger<SaleInvoiceEmailService>.Instance);
    }

    private static SendSaleInvoiceEmailRequestDto Manual() => new() { ToEmail = AlternateEmail, RequestId = Guid.NewGuid() };

    private static async Task ConflictAsync(string code, Func<Task> invoke)
        => Assert.Equal(code, (await Assert.ThrowsAsync<InvalidOperationException>(invoke)).Message);

    private sealed class NoHttpContext : IOperationalContextAccessor
    {
        public Task<OperationalContext> GetRequiredContextAsync() => throw new InvalidOperationException("No identity in worker.");
    }

    private sealed class FakeSmtp : IEmailSenderService
    {
        public ConcurrentQueue<(int CompanyId, OutboundEmailMessage Message)> Messages { get; } = new();
        public Func<CancellationToken, Task>? Result { get; set; }
        public Func<OutboundEmailMessage, CancellationToken, Task>? OnInvoice { get; set; }

        public Task SendAsync(CompanyEmailSettings settings, string smtpPassword, OutboundEmailMessage message, CancellationToken cancellationToken = default)
        {
            Messages.Enqueue((settings.CompanyId, message));
            return Result?.Invoke(cancellationToken) ?? Task.CompletedTask;
        }

        public Task SendInvoiceAsync(CompanyEmailSettings settings, string smtpPassword, OutboundEmailMessage message, CancellationToken ct)
        {
            if (OnInvoice is null) return SendAsync(settings, smtpPassword, message, ct);
            Messages.Enqueue((settings.CompanyId, message));
            return OnInvoice(message, ct);
        }
    }

    private sealed class LoseAcceptedSave : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData,
            InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (eventData.Context!.ChangeTracker.Entries<SaleInvoiceEmailDelivery>().Any(d => d.Entity.Status == "Succeeded"))
                throw new IOException("Simulated persistence loss after SMTP acceptance.");
            return base.SavingChangesAsync(eventData, result, cancellationToken);
        }
    }
}
