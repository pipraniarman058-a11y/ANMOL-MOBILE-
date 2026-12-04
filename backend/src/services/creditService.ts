import { Types } from 'mongoose';
import { CreditAccount, ICreditAccount } from '../models/CreditAccount';
import { CreditTransaction } from '../models/CreditTransaction';
import { Payment, PaymentChannel } from '../models/Payment';
import { Order } from '../models/Order';
import { AppError } from '../utils/errors';
import { generateReceiptNumber } from '../utils/generators';
import { logAudit } from '../utils/audit';

export async function ensureCreditAccount(retailerId: string | Types.ObjectId): Promise<ICreditAccount> {
  let account = await CreditAccount.findOne({ retailer: retailerId });
  if (!account) {
    account = await CreditAccount.create({
      retailer: retailerId,
      isEnabled: false,
      status: 'ACTIVE',
      creditLimit: 0,
      usedCredit: 0,
      outstandingBalance: 0,
    });
  }
  return account;
}

export async function updateRetailerCreditSettings(params: {
  retailerId: string;
  adminId: string;
  isEnabled?: boolean;
  status?: 'ACTIVE' | 'FROZEN' | 'CLOSED';
  creditLimit?: number;
  dueDate?: Date | null;
  graceDays?: number;
  notes?: string;
}): Promise<ICreditAccount> {
  const account = await ensureCreditAccount(params.retailerId);

  if (typeof params.creditLimit === 'number' && params.creditLimit < account.usedCredit) {
    throw new AppError(
      `Credit limit cannot be set below currently used credit (₹${account.usedCredit})`,
      400,
      'INVALID_CREDIT_LIMIT'
    );
  }

  if (typeof params.isEnabled === 'boolean') account.isEnabled = params.isEnabled;
  if (params.status) account.status = params.status;
  if (typeof params.creditLimit === 'number') account.creditLimit = params.creditLimit;
  if (params.dueDate !== undefined) account.dueDate = params.dueDate;
  if (typeof params.graceDays === 'number') account.graceDays = params.graceDays;
  if (params.notes !== undefined) account.notes = params.notes;
  account.updatedBy = new Types.ObjectId(params.adminId);

  await account.save();

  await logAudit({
    actorRole: 'ADMIN',
    actorId: params.adminId,
    action: 'UPDATE_RETAILER_CREDIT',
    targetModel: 'CreditAccount',
    targetId: account._id.toString(),
    metadata: {
      retailerId: params.retailerId,
      isEnabled: account.isEnabled,
      status: account.status,
      creditLimit: account.creditLimit,
      dueDate: account.dueDate,
    },
  });

  return account;
}

export async function debitCreditForOrder(params: {
  retailerId: string;
  orderId: Types.ObjectId;
  orderNumber: string;
  amount: number;
}): Promise<ICreditAccount> {
  const account = await ensureCreditAccount(params.retailerId);
  if (!account.isEnabled || account.status !== 'ACTIVE') {
    throw new AppError(
      'Udhaar credit facility is not enabled or is frozen for your account',
      403,
      'UDHAAR_NOT_ENABLED'
    );
  }

  // Atomic conditional update prevents race conditions exceeding credit limit
  const updated = await CreditAccount.findOneAndUpdate(
    {
      _id: account._id,
      isEnabled: true,
      status: 'ACTIVE',
      $expr: {
        $lte: [{ $add: ['$usedCredit', params.amount] }, '$creditLimit'],
      },
    },
    {
      $inc: {
        usedCredit: params.amount,
        outstandingBalance: params.amount,
      },
    },
    { new: true }
  );

  if (!updated) {
    const available = Math.max(0, Number((account.creditLimit - account.usedCredit).toFixed(2)));
    throw new AppError(
      `Insufficient Udhaar credit. Available credit: ₹${available}, Required: ₹${params.amount}`,
      400,
      'INSUFFICIENT_CREDIT',
      { availableCredit: available, requiredAmount: params.amount }
    );
  }

  const balanceBefore = Number((updated.outstandingBalance - params.amount).toFixed(2));
  const balanceAfter = Number(updated.outstandingBalance.toFixed(2));

  await CreditTransaction.create({
    retailer: params.retailerId,
    creditAccount: updated._id,
    order: params.orderId,
    type: 'DEBIT',
    amount: params.amount,
    balanceBefore,
    balanceAfter,
    description: `Order ${params.orderNumber} placed on Udhaar`,
    dueDate: updated.dueDate ?? null,
  });

  return updated;
}

export async function reverseCreditForCancelledOrder(params: {
  retailerId: string;
  orderId: Types.ObjectId;
  orderNumber: string;
  amount: number;
  adminId?: string;
}): Promise<void> {
  const account = await CreditAccount.findOne({ retailer: params.retailerId });
  if (!account) return;

  const balanceBefore = account.outstandingBalance;
  const decrement = Math.min(balanceBefore, params.amount);
  const usedDecrement = Math.min(account.usedCredit, params.amount);

  if (decrement <= 0 && usedDecrement <= 0) return;

  const updated = await CreditAccount.findOneAndUpdate(
    { _id: account._id },
    {
      $inc: {
        usedCredit: -usedDecrement,
        outstandingBalance: -decrement,
      },
    },
    { new: true }
  );

  if (updated) {
    await CreditTransaction.create({
      retailer: params.retailerId,
      creditAccount: updated._id,
      order: params.orderId,
      type: 'CREDIT',
      amount: decrement,
      balanceBefore,
      balanceAfter: Math.max(0, Number(updated.outstandingBalance.toFixed(2))),
      description: `Reversal for cancelled Udhaar order ${params.orderNumber}`,
      createdBy: params.adminId ? new Types.ObjectId(params.adminId) : undefined,
    });
  }
}

export async function recordRetailerPayment(params: {
  retailerId: string;
  adminId: string;
  amount: number;
  method: PaymentChannel;
  type: 'ORDER_PAYMENT' | 'UDHAAR_REPAYMENT';
  orderId?: string;
  notes?: string;
  paidAt?: Date;
}) {
  if (params.amount <= 0) {
    throw new AppError('Payment amount must be greater than zero', 400, 'INVALID_AMOUNT');
  }

  let linkedOrder = null;
  if (params.orderId) {
    linkedOrder = await Order.findOne({ _id: params.orderId, retailer: params.retailerId });
    if (!linkedOrder) {
      throw new AppError('Linked order not found for this retailer', 404, 'ORDER_NOT_FOUND');
    }
  }

  const payment = await Payment.create({
    receiptNumber: generateReceiptNumber(),
    order: linkedOrder?._id,
    retailer: params.retailerId,
    amount: Number(params.amount.toFixed(2)),
    method: params.method,
    type: params.type,
    status: 'COMPLETED',
    verifiedByServer: true,
    recordedBy: new Types.ObjectId(params.adminId),
    notes: params.notes,
    paidAt: params.paidAt ?? new Date(),
  });

  if (linkedOrder) {
    const newPaid = Number((linkedOrder.paidAmount + params.amount).toFixed(2));
    linkedOrder.paidAmount = Math.min(linkedOrder.totalAmount, newPaid);
    linkedOrder.paymentStatus =
      linkedOrder.paidAmount >= linkedOrder.totalAmount ? 'PAID' : 'PARTIAL';
    await linkedOrder.save();
  }

  if (params.type === 'UDHAAR_REPAYMENT' || linkedOrder?.paymentMethod === 'UDHAAR') {
    const account = await ensureCreditAccount(params.retailerId);
    const balanceBefore = account.outstandingBalance;
    const creditReduction = Math.min(balanceBefore, params.amount);
    const usedReduction = Math.min(account.usedCredit, params.amount);

    const updated = await CreditAccount.findOneAndUpdate(
      { _id: account._id },
      {
        $inc: {
          usedCredit: -usedReduction,
          outstandingBalance: -creditReduction,
        },
      },
      { new: true }
    );

    if (updated) {
      await CreditTransaction.create({
        retailer: params.retailerId,
        creditAccount: updated._id,
        order: linkedOrder?._id,
        payment: payment._id,
        type: 'CREDIT',
        amount: params.amount,
        balanceBefore,
        balanceAfter: Math.max(0, Number(updated.outstandingBalance.toFixed(2))),
        description: `Payment received (${payment.receiptNumber}) via ${params.method}`,
        createdBy: new Types.ObjectId(params.adminId),
      });
    }
  }

  await logAudit({
    actorRole: 'ADMIN',
    actorId: params.adminId,
    action: 'RECORD_PAYMENT_RECEIPT',
    targetModel: 'Payment',
    targetId: payment._id.toString(),
    metadata: {
      retailerId: params.retailerId,
      receiptNumber: payment.receiptNumber,
      amount: payment.amount,
      method: payment.method,
      type: payment.type,
    },
  });

  return payment;
}
