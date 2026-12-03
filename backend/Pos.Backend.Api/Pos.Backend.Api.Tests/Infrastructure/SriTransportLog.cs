using Microsoft.Extensions.Logging;
using Pos.Backend.Api.Infrastructure.Services;

namespace Pos.Backend.Api.Tests.Infrastructure;

internal sealed class SriTransportLog : ILogger<SriWebServiceClient>
{
    internal sealed record Entry(Exception? Exception, string Message, IReadOnlyDictionary<string, object?> Fields);

    internal List<Entry> Entries { get; } = [];

    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
        Func<TState, Exception?, string> formatter)
        => Entries.Add(new(exception, formatter(state, exception),
            ((IEnumerable<KeyValuePair<string, object?>>)state!).ToDictionary()));
}
