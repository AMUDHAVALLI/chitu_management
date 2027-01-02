import { z } from "zod";
import { parsePercent, parseRupees } from "@/lib/calc/money";
import { t } from "@/lib/i18n/en";

const id = z.uuid();
const optionalId = z.union([z.literal(""), id]).transform((v) => v || null);
const name = z.string().trim().min(1, t.errors.name).max(100);
const phone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.union([z.literal(""), z.string().regex(/^[6-9]\d{9}$/, t.errors.phone)]))
  .transform((v) => v || null);

const wholeNumber = (min: number, max: number, message: string) =>
  z.string().trim().regex(/^\d+$/, message).transform(Number).pipe(z.number().min(min, message).max(max, message));

const amount = z.string().transform((v, ctx) => {
  const paise = parseRupees(v);
  if (paise === null || paise === 0) {
    ctx.addIssue({ code: "custom", message: t.errors.amount });
    return z.NEVER;
  }
  return paise;
});

const percent = z.string().transform((v, ctx) => {
  const bps = parsePercent(v);
  if (bps === null) {
    ctx.addIssue({ code: "custom", message: t.errors.percent });
    return z.NEVER;
  }
  return bps;
});

const startMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, t.errors.month)
  .transform((v) => `${v}-01`);

const rounding = z.enum(["keep_paise", "round_up", "round_down"]);
const companyMonth = z.union([
  z.literal("").transform(() => null),
  wholeNumber(1, 200, t.errors.companyMonth),
]);

export const loginSchema = z.object({
  email: z.email(t.errors.email),
  password: z.string().min(1, t.errors.password),
});

// Every member needs a number: reminders are sent to it.
const requiredPhone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, t.errors.memberPhone));

export const memberSchema = z.object({
  name,
  phone: requiredPhone,
  introducedBy: optionalId,
  notes: z.string().trim().max(1000).transform((v) => v || null),
});

export const newGroupSchema = z
  .object({
    name,
    chitValue: amount,
    seatCount: wholeNumber(2, 200, t.errors.seatCount),
    startMonth,
    dueDay: wholeNumber(1, 31, t.errors.dueDay),
    rounding,
    commission: percent,
    companyMonth,
  })
  .refine((g) => g.companyMonth === null || g.companyMonth <= g.seatCount, {
    message: t.errors.companyMonth,
  });

export const groupSettingsSchema = z.object({
  groupId: id,
  name,
  startMonth,
  dueDay: wholeNumber(1, 31, t.errors.dueDay),
  rounding,
  companyMonth,
  companySeatId: optionalId,
});

export const rateSchema = z.object({
  groupId: id,
  fromMonth: wholeNumber(1, 200, t.errors.fromMonth),
  commission: percent,
});

export const seatSchema = z
  .object({
    seatId: id,
    memberId: optionalId,
    collectedThrough: optionalId,
    collectorId: optionalId,
  })
  .refine((s) => !s.collectedThrough || s.collectedThrough !== s.memberId, {
    message: t.errors.paidThroughSelf,
  });

export const assignSeatsSchema = z.object({
  groupId: id,
  memberId: z.uuid(t.errors.member),
  count: wholeNumber(1, 200, t.errors.notEnoughSeats),
});

const newPassword = z.string().min(8, t.errors.password).max(72, t.errors.password);

export const passwordSchema = z.object({ current: z.string().min(1, t.account.wrongCurrent), password: newPassword });
export const resetPasswordSchema = z.object({ password: newPassword });

export const newCollectorSchema = z.object({
  name,
  phone,
  email: z.email(t.errors.email),
  password: z.string().min(8, t.errors.password),
});

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t.errors.date);
const mode = z.enum(["cash", "gpay", "bank"]);
const reference = z.string().trim().max(100).transform((v) => v || null);
const reason = z.string().trim().min(1, t.errors.reason).max(500);
const paiseText = wholeNumber(0, Number.MAX_SAFE_INTEGER, t.errors.generic);

export const monthSchema = z.object({
  winnerSeatId: z.uuid(t.auction.chooseWinner),
  auction: z.union([z.literal("").transform(() => null), amount]).optional(),
  expectedDue: paiseText,
  checked: z.literal("yes", t.errors.confirmFirst),
});

export const correctionSchema = monthSchema.extend({ reason });

export const receiptSchema = z.object({ requestId: id, paidOn: date, mode, reference });

export const payoutSchema = z.object({ requestId: id, amount, paidOn: date, mode, reference });

export const reasonSchema = z.object({ reason });

export const messageSettingsSchema = z
  .object({
    upiId: z.union([z.literal(""), z.string().trim().regex(/^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/, t.errors.upi)]),
    payeeName: z.string().trim().max(50),
    template: z.string().trim().min(1, t.errors.template).max(1000),
  })
  .refine((s) => !s.upiId || s.payeeName, { message: t.errors.payee });
