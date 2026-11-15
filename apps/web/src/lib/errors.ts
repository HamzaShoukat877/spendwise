/**
 * Turns API error codes into messages a person can act on. The API returns
 * { error: CODE, message, fields?, violations? }; this is the one place that decides
 * what the user reads, so the wording stays consistent across toasts, banners and fields.
 */

export interface HumanError {
  /** Short sentence for a toast title or banner. */
  title: string;
  /** Optional second line: what to do next, or the details. */
  description?: string;
}

interface ErrorBody {
  error?: string;
  message?: string;
  fields?: { path: string; message: string }[];
  violations?: { code: string; maxAgeDays?: number }[];
}

const BY_CODE: Record<string, HumanError> = {
  NETWORK: { title: "You're offline or the connection dropped", description: 'Check your internet connection and try again.' },
  SERVER_UNREACHABLE: { title: "The server isn't responding", description: 'This is usually temporary. Wait a moment and try again.' },
  INTERNAL: { title: 'Something went wrong on our side', description: 'Your change was not saved. Please try again.' },
  UNEXPECTED: { title: 'Something went wrong in this page', description: 'Reload the page and try again.' },

  UNAUTHENTICATED: { title: 'Please sign in to continue' },
  TOKEN_EXPIRED: { title: 'Your session has ended', description: 'Sign in again to pick up where you left off.' },
  SESSION_EXPIRED: { title: 'Your session has ended', description: 'Sign in again to pick up where you left off.' },
  BAD_CREDENTIALS: { title: 'Email or password is incorrect', description: 'Check both and try again.' },
  TOO_MANY_ATTEMPTS: { title: 'Too many failed sign-in attempts' },
  TOO_MANY_REQUESTS: { title: "You're going a little fast", description: 'Wait a minute, then try again.' },
  EMAIL_TAKEN: { title: 'An account with this email already exists', description: 'Sign in instead, or use another email.' },
  BAD_ORIGIN: { title: 'This request was blocked for your safety', description: 'Reload the page and try again.' },

  FORBIDDEN: { title: "Your role doesn't allow this", description: 'Ask an admin or the owner if you need access.' },
  SELF_APPROVAL: { title: "You can't approve or reject your own expense", description: 'Another manager or admin needs to review it.' },
  ELEVATED_APPROVAL_REQUIRED: { title: 'This expense needs an admin to approve it', description: "It's above the category's approval limit for managers." },
  INVALID_TRANSITION: { title: "This expense can't do that in its current status", description: 'Reload the page to see its latest status.' },
  NOT_EDITABLE: { title: "This expense can't be edited anymore", description: 'Only the submitter can edit a draft or rejected expense.' },
  REASON_REQUIRED: { title: 'Add a reason for rejecting', description: 'The submitter sees it, so they know what to fix.' },
  INVALID_AMOUNT: { title: "That amount isn't valid", description: 'Enter an amount above 0 and up to 10,000,000.00, like 125.50.' },
  STALE: { title: 'Someone else just changed this', description: 'Reload the page to see the latest version, then try again.' },

  NOT_FOUND: { title: "We couldn't find that", description: 'It may have been removed, or you may not have access to it.' },
  ALREADY_EXISTS: { title: 'That name or address is already taken', description: 'Pick a different one.' },
  ALREADY_MEMBER: { title: 'This person is already on the team' },
  LAST_OWNER: { title: 'An organisation needs at least one owner', description: 'Make someone else an owner first.' },
  INVITE_EXPIRED: { title: 'This invitation has expired or was already used', description: 'Ask the person who invited you for a new link.' },
};

const VIOLATION_TEXT: Record<string, (v: { maxAgeDays?: number }) => string> = {
  RECEIPT_REQUIRED: () => 'This category needs a receipt link.',
  FUTURE_DATE: () => "The date can't be in the future.",
  TOO_OLD: (v) => `Expenses older than ${v.maxAgeDays ?? 90} days can't be submitted.`,
};

/** Messages that come from frameworks rather than from us, and are never shown as-is. */
const TECHNICAL = /exception|cannot (get|post|patch|delete|put)|internal server error|validation failed \(|unexpected token|failed to fetch|econn|prisma|undefined|null/i;

export function humanizeError(status: number, body: ErrorBody): HumanError {
  const code = body.error ?? 'UNKNOWN';

  if (code === 'VALIDATION_FAILED' && body.fields?.length) {
    const first = humanizeField(body.fields[0]!.path, body.fields[0]!.message);
    return body.fields.length === 1
      ? { title: 'Please fix the highlighted field', description: first }
      : { title: `Please fix the ${body.fields.length} highlighted fields`, description: first };
  }
  if (code === 'POLICY_VIOLATION') {
    const lines = (body.violations ?? []).map((v) => VIOLATION_TEXT[v.code]?.(v) ?? 'It breaks the category policy.');
    return { title: "This expense can't be submitted yet", description: lines.join(' ') || undefined };
  }
  if (code === 'TOO_MANY_ATTEMPTS' && body.message) {
    // The API says how long to wait; keep that part.
    return { title: BY_CODE.TOO_MANY_ATTEMPTS!.title, description: body.message.replace(/^Too many failed sign-ins for this email\.\s*/, '') || undefined };
  }
  if (BY_CODE[code]) return BY_CODE[code]!;

  // The Next.js proxy answers with a plain 500/502/503/504 page when the API is down.
  if (status === 0) return BY_CODE.NETWORK!;
  // A non-JSON 5xx (code UNKNOWN) comes from the proxy, not the API: the API itself is unreachable.
  if (status >= 500) return code === 'UNKNOWN' ? BY_CODE.SERVER_UNREACHABLE! : BY_CODE.INTERNAL!;
  if (status === 401) return BY_CODE.UNAUTHENTICATED!;
  if (status === 403) return BY_CODE.FORBIDDEN!;
  if (status === 404) return BY_CODE.NOT_FOUND!;
  if (status === 409) return BY_CODE.STALE!;
  if (status === 429) return BY_CODE.TOO_MANY_REQUESTS!;

  // Our own API messages are written for people; framework ones are not.
  if (body.message && !TECHNICAL.test(body.message)) return { title: body.message };
  return { title: "That didn't work", description: 'Please check what you entered and try again.' };
}

const FIELD_LABEL: Record<string, string> = {
  name: 'Name',
  email: 'Email',
  password: 'Password',
  slug: 'URL',
  currency: 'Currency',
  categoryId: 'Category',
  amount: 'Amount',
  spentOn: 'Date',
  merchant: 'Merchant',
  description: 'Description',
  receiptUrl: 'Receipt link',
  maxAmount: 'Approval limit',
  reason: 'Reason',
  role: 'Role',
};

/** Rewrites zod's default wording ("String must contain at least 2 character(s)") into plain English. */
export function humanizeField(path: string, message: string): string {
  const label = FIELD_LABEL[path.split('.').pop() ?? ''] ?? 'This field';
  const lower = label.toLowerCase();
  let m: RegExpMatchArray | null;
  if ((m = message.match(/at least (\d+) character/))) return `${label} needs at least ${m[1]} characters.`;
  if ((m = message.match(/at most (\d+) character/))) return `${label} can be at most ${m[1]} characters.`;
  if (/^required$/i.test(message)) return `${label} is required.`;
  if (/^invalid email/i.test(message)) return 'Enter a valid email address, like name@company.com.';
  if (/^invalid uuid/i.test(message)) return `Choose a ${lower}.`;
  if (/^invalid url/i.test(message)) return 'Enter a full link that starts with https://';
  if (/^invalid enum value/i.test(message)) return `Choose a ${lower} from the list.`;
  if (/^expected .+, received/i.test(message) || /^invalid( input)?$/i.test(message)) return `${label} isn't in the right format.`;
  return message.endsWith('.') ? message : `${message}.`;
}
