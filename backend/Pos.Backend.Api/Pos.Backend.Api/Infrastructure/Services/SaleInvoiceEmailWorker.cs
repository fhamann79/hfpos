namespace Pos.Backend.Api.Infrastructure.Services;

internal sealed class SaleInvoiceEmailWorker(
    IServiceScopeFactory scopes, ILogger<SaleInvoiceEmailWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                List<int> due;
                await using (var query = scopes.CreateAsyncScope())
                    due = await query.ServiceProvider.GetRequiredService<SaleInvoiceEmailService>().FindDueAsync(stoppingToken);

                foreach (var id in due)
                {
                    try
                    {
                        await using var scope = scopes.CreateAsyncScope();
                        await scope.ServiceProvider.GetRequiredService<SaleInvoiceEmailService>().ProcessAsync(id, stoppingToken);
                    }
                    catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                    {
                        logger.LogWarning("Invoice email job {DeliveryId} could not be processed ({ErrorType}).", id, ex.GetType().Name);
                    }
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("Invoice email queue could not be polled ({ErrorType}).", ex.GetType().Name);
            }
        }
    }
}
