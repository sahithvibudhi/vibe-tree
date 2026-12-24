import crypto from 'crypto';

/**
 * Tokens that let an agent report, and nothing else. Each one names the
 * terminal it was made for, so a report cannot claim another terminal.
 * Agents running outside VibeTree share a token with no terminal.
 */
export class ReportTokens {
  private readonly key = crypto.randomBytes(32);

  create(terminalId = ''): string {
    return `${terminalId}.${this.sign(terminalId)}`;
  }

  verify(token: string | undefined): { terminalId?: string } | null {
    const separator = token?.lastIndexOf('.') ?? -1;
    if (!token || separator < 0) return null;

    const terminalId = token.slice(0, separator);
    const actual = Buffer.from(token.slice(separator + 1));
    const expected = Buffer.from(this.sign(terminalId));
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    return { terminalId: terminalId || undefined };
  }

  private sign(terminalId: string): string {
    return crypto.createHmac('sha256', this.key).update(terminalId).digest('hex');
  }
}
