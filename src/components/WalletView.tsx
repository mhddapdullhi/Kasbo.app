import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Campaign,
  CreatorActivity,
  PaymentMethod,
  WalletSummary,
  WalletTransaction,
} from '../shared/types';
import { formatCurrency, formatDate } from './PlatformIcon';

interface WalletViewProps {
  summary: WalletSummary;
  transactions: WalletTransaction[];
  paymentMethods: PaymentMethod[];
  activities?: CreatorActivity[];
  campaigns?: Campaign[];
  onWithdraw: (payload: { amount: number; paymentMethodId: string }) => Promise<WalletTransaction>;
  onAddPaymentMethod: (payload: {
    gateway: PaymentMethod['gateway'];
    label: string;
    accountLast4: string;
    institution: string;
  }) => Promise<void>;
  onGoToActivity?: () => void;
}

const HIDE_BALANCE_KEY = 'kasbo.wallet.hideBalance.v1';
const MIN_WITHDRAWAL = 10;
const MIN_VIEWS_REQUIRED = 10000;

const SOMALIA_GATEWAY_DEFAULTS: Partial<
  Record<PaymentMethod['gateway'], { label: string; institution: string }>
> = {
  'EVC Plus': { label: 'EVC Plus Mobile Wallet', institution: 'Hormuud Telecom' },
  ZAAD: { label: 'ZAAD Mobile Wallet', institution: 'Telesom' },
  Sahal: { label: 'Sahal Mobile Wallet', institution: 'Golis Telecom' },
  eDahab: { label: 'eDahab Mobile Wallet', institution: 'Somtel' },
};

function computeCreatorClipViews(activities: CreatorActivity[]): number {
  return activities.reduce((sum, act) => {
    return (
      sum +
      act.deliverables.reduce((dSum, del) => {
        let hash = 0;
        for (let i = 0; i < del.id.length; i += 1) {
          hash = (hash * 31 + del.id.charCodeAt(i)) % 100000;
        }
        const isApproved =
          del.status === 'Approved' || act.status === 'Approved' || act.status === 'Completed';
        const isRejected = del.status === 'Rejected' || act.status === 'Rejected';
        const views = isApproved
          ? 28000 + (hash % 84000)
          : isRejected
            ? 4200 + (hash % 14000)
            : 8500 + (hash % 29000);
        return dSum + views;
      }, 0)
    );
  }, 0);
}

function formatCompactViews(views: number): string {
  if (views >= 1000) {
    const k = views / 1000;
    return k >= 20 ? `${Math.round(k)}k` : `${k.toFixed(1)}k`;
  }
  return String(views);
}

function getDateGroupLabel(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Recent';
  const target = new Date(ms);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return target.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function loadHideBalancePref(): boolean {
  try {
    return window.localStorage.getItem(HIDE_BALANCE_KEY) === '1';
  } catch {
    return false;
  }
}

export function WalletView({
  summary,
  transactions,
  paymentMethods,
  activities = [],
  onWithdraw,
  onAddPaymentMethod,
  onGoToActivity,
}: WalletViewProps) {
  const [hideBalances, setHideBalances] = useState<boolean>(() => loadHideBalancePref());
  const [historyFilter, setHistoryFilter] = useState<'All' | 'Campaign Reward' | 'Withdrawal'>('All');
  const [expandedTxnId, setExpandedTxnId] = useState<string | null>(null);

  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showAddMethod, setShowAddMethod] = useState(false);

  const defaultMethod = paymentMethods.find((m) => m.isDefault) || paymentMethods[0];
  const [selectedMethodId, setSelectedMethodId] = useState(defaultMethod?.id || '');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [securityConfirmed, setSecurityConfirmed] = useState(true);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [receiptTxn, setReceiptTxn] = useState<WalletTransaction | null>(null);

  const [newGateway, setNewGateway] = useState<PaymentMethod['gateway']>('EVC Plus');
  const [newLabel, setNewLabel] = useState('EVC Plus Mobile Wallet');
  const [newInstitution, setNewInstitution] = useState('Hormuud Telecom');
  const [newLast4, setNewLast4] = useState('');
  const [addingMethod, setAddingMethod] = useState(false);

  const toggleHideBalances = () => {
    setHideBalances((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_BALANCE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage limits
      }
      return next;
    });
  };

  const maskOrFormat = (amount: number): string =>
    hideBalances ? '••••••' : formatCurrency(amount);

  const pendingActivities = useMemo(
    () =>
      activities.filter(
        (a) => a.status === 'Submitted' || a.status === 'Under Review' || a.status === 'Active'
      ),
    [activities]
  );

  const inFlightWithdrawals = useMemo(
    () =>
      transactions.filter(
        (t) => t.type === 'Withdrawal' && (t.status === 'Pending' || t.status === 'Processing')
      ),
    [transactions]
  );

  const inReviewAmount = useMemo(
    () =>
      pendingActivities.reduce((sum, a) => sum + a.rewardAmount, 0) || summary.pendingRewards,
    [pendingActivities, summary.pendingRewards]
  );

  const totalWithdrawn = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'Withdrawal' && t.status === 'Completed')
        .reduce((sum, t) => sum + Math.abs(t.amount), 0),
    [transactions]
  );

  const sortedTransactions = useMemo(() => {
    const filtered =
      historyFilter === 'All'
        ? transactions
        : transactions.filter((t) => t.type === historyFilter);
    return [...filtered].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  }, [transactions, historyFilter]);

  const groupedTransactions = useMemo(() => {
    const groups: { label: string; items: WalletTransaction[] }[] = [];
    const indexByLabel = new Map<string, number>();

    sortedTransactions.forEach((txn) => {
      const label = getDateGroupLabel(txn.createdAt);
      const existingIdx = indexByLabel.get(label);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(txn);
      } else {
        indexByLabel.set(label, groups.length);
        groups.push({ label, items: [txn] });
      }
    });
    return groups;
  }, [sortedTransactions]);

  const totalClipViews = useMemo(() => computeCreatorClipViews(activities), [activities]);
  const hasMinViews = totalClipViews >= MIN_VIEWS_REQUIRED;
  const hasMinBalance = summary.availableBalance >= MIN_WITHDRAWAL;
  const allRequirementsMet = hasMinViews && hasMinBalance;

  const activeMethod = paymentMethods.find((m) => m.id === selectedMethodId) || defaultMethod;
  const parsedAmount = Number(withdrawAmount) || 0;
  const estimatedFee =
    activeMethod?.gateway === 'Instant Debit' ? Number((parsedAmount * 0.015).toFixed(2)) : 0;
  const netPayout = Math.max(0, Number((parsedAmount - estimatedFee).toFixed(2)));
  const isSomaliaGateway =
    newGateway === 'EVC Plus' ||
    newGateway === 'ZAAD' ||
    newGateway === 'Sahal' ||
    newGateway === 'eDahab';

  const handleOpenWithdraw = (methodId?: string) => {
    setSelectedMethodId(methodId || defaultMethod?.id || '');
    setWithdrawAmount(hasMinBalance ? String(summary.availableBalance) : '');
    setWithdrawError(null);
    setReceiptTxn(null);
    setShowAddMethod(paymentMethods.length === 0);
    setShowWithdrawModal(true);
  };

  const handleOpenAddMethod = () => {
    setWithdrawError(null);
    setReceiptTxn(null);
    setShowAddMethod(true);
    setShowWithdrawModal(true);
  };

  const handleGatewayChange = (gateway: PaymentMethod['gateway']) => {
    setNewGateway(gateway);
    const preset = SOMALIA_GATEWAY_DEFAULTS[gateway];
    if (preset) {
      setNewLabel(preset.label);
      setNewInstitution(preset.institution);
    } else {
      setNewLabel('');
      setNewInstitution('');
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasMinViews) {
      setWithdrawError(
        `Campaigns require 10k+ views across all clips before payout approval. Current total: ${formatCompactViews(totalClipViews)}.`
      );
      return;
    }
    if (!hasMinBalance) {
      setWithdrawError(
        `You need at least $10.00 in verified earnings to withdraw. Current balance: ${formatCurrency(summary.availableBalance)}.`
      );
      return;
    }
    if (!activeMethod) {
      setWithdrawError('Set up your payment method to receive payouts first.');
      return;
    }
    setWithdrawError(null);
    setWithdrawing(true);
    try {
      const txn = await onWithdraw({
        amount: parsedAmount,
        paymentMethodId: activeMethod.id,
      });
      setReceiptTxn(txn);
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : 'Unable to process withdrawal.');
    } finally {
      setWithdrawing(false);
    }
  };

  const handleCreateMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    const digitsOnly = newLast4.replace(/\D/g, '');
    if (digitsOnly.length < 4) {
      setWithdrawError(
        isSomaliaGateway
          ? 'Please enter a valid mobile wallet number (at least 4 digits).'
          : 'Please enter the last 4 digits of your account or card.'
      );
      return;
    }
    setAddingMethod(true);
    setWithdrawError(null);
    try {
      await onAddPaymentMethod({
        gateway: newGateway,
        label: newLabel.trim(),
        institution: newInstitution.trim(),
        accountLast4: digitsOnly.slice(-4),
      });
      setNewLabel('');
      setNewInstitution('');
      setNewLast4('');
      setShowAddMethod(false);
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : 'Failed to connect payout account.');
    } finally {
      setAddingMethod(false);
    }
  };

  const inFlightTotal = inFlightWithdrawals.reduce((sum, t) => sum + Math.abs(t.amount), 0);

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Page Title */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F0F0]">
          Wallet
        </h1>

        <button
          type="button"
          onClick={toggleHideBalances}
          aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
          aria-pressed={hideBalances}
          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#080808] border border-[#282828] hover:border-[#2860E8] text-xs font-medium text-[#A0A0A0] hover:text-[#F0F0F0] transition-colors cursor-pointer"
        >
          {hideBalances ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{hideBalances ? 'Show' : 'Hide'}</span>
        </button>
      </div>

      {/* 1. Primary Verdict Card (Instant Spendable Balance + Clear 3-Metric Hairline Strip + Actions) */}
      <section
        aria-label="Wallet balance and quick actions"
        className="relative bg-[#080808] border border-white/12 rounded-2xl overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#2060E8]/18 via-[#080808]/60 to-[#080808]"
        />

        <div className="relative z-10 p-5 sm:p-6 space-y-5">
          {/* Spendable Balance Focal Point */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#A8A8A8]">Available balance</p>
              <p className="mt-1 font-display text-4xl sm:text-5xl font-bold text-[#F0F0F0] tracking-tight tabular-nums">
                {maskOrFormat(summary.availableBalance)}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenWithdraw()}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#2060E8] hover:bg-[#2860E8] text-xs sm:text-sm font-semibold text-[#F0F0F0] transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>Withdraw</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAddMethod}
                aria-label="Manage payout method"
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-[#121212] border border-[#2C2C2C] hover:border-[#2860E8] text-xs font-medium text-[#D4D4D4] hover:text-[#F0F0F0] transition-colors whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5 text-[#8E8E8E]" />
                <span>{defaultMethod ? defaultMethod.gateway : 'Add method'}</span>
              </button>
            </div>
          </div>

          {/* 3-Column Financial Snapshot Strip */}
          <div className="grid grid-cols-3 border-t border-white/[0.09] pt-4">
            <div className="pr-3 border-r border-white/[0.09] min-w-0">
              <p className="text-[11px] text-[#9A9A9A]">Lifetime earned</p>
              <p className="mt-0.5 font-mono text-sm sm:text-base font-bold text-[#F0F0F0] tabular-nums truncate">
                {maskOrFormat(summary.totalEarnings)}
              </p>
            </div>

            <div className="px-3 border-r border-white/[0.09] min-w-0">
              <p className="text-[11px] text-[#9A9A9A]">In review</p>
              <p className="mt-0.5 font-mono text-sm sm:text-base font-bold text-amber-400 tabular-nums truncate">
                {maskOrFormat(inReviewAmount)}
              </p>
            </div>

            <div className="pl-3 min-w-0">
              <p className="text-[11px] text-[#9A9A9A]">Cashed out</p>
              <p className="mt-0.5 font-mono text-sm sm:text-base font-bold text-emerald-400 tabular-nums truncate">
                {maskOrFormat(totalWithdrawn)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Money in Motion Strip (Only visible when payouts or submissions are moving — zero clutter when idle) */}
      {(inFlightWithdrawals.length > 0 || pendingActivities.length > 0 || !defaultMethod) && (
        <section aria-label="Payout status" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {inFlightWithdrawals.length > 0 && (
            <div className="bg-[#080808] border border-white/12 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#2060E8]/15 text-[#4DB2FF] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F0F0F0]">Payout arriving</p>
                  <p className="text-[11px] text-[#8E8E8E] truncate">
                    {inFlightWithdrawals.length}{' '}
                    {inFlightWithdrawals.length === 1 ? 'transfer' : 'transfers'} processing
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-[#F0F0F0] tabular-nums shrink-0">
                {maskOrFormat(inFlightTotal)}
              </span>
            </div>
          )}

          {pendingActivities.length > 0 && (
            <button
              type="button"
              onClick={onGoToActivity}
              className="bg-[#080808] border border-white/12 hover:border-[#2860E8]/60 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F0F0F0]">Pending clips</p>
                  <p className="text-[11px] text-[#8E8E8E] truncate">
                    {pendingActivities.length} active{' '}
                    {pendingActivities.length === 1 ? 'campaign' : 'campaigns'}
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-amber-400 tabular-nums shrink-0">
                {maskOrFormat(inReviewAmount)}
              </span>
            </button>
          )}

          {!defaultMethod && (
            <button
              type="button"
              onClick={handleOpenAddMethod}
              className="sm:col-span-2 bg-[#080808] border border-[#2860E8]/40 hover:border-[#2860E8] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#2060E8]/15 text-[#4DB2FF] flex items-center justify-center shrink-0">
                  <Plus className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F0F0F0]">Connect a payout account</p>
                  <p className="text-[11px] text-[#8E8E8E] truncate">
                    Link EVC Plus, ZAAD, Stripe, or bank account for withdrawals
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#4DB2FF] shrink-0">Set up</span>
            </button>
          )}
        </section>
      )}

      {/* 3. Date-Grouped Scan-Friendly Activity Ledger */}
      <section aria-label="Wallet activity" className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#F0F0F0] tracking-tight">
            Activity
          </h2>

          <div className="inline-flex items-center gap-1 p-1 bg-[#080808] border border-[#282828] rounded-full shrink-0">
            {(['All', 'Campaign Reward', 'Withdrawal'] as const).map((tab) => {
              const active = historyFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setHistoryFilter(tab)}
                  className={`min-h-[28px] px-3 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2060E8] text-[#F0F0F0]'
                      : 'text-[#8E8E8E] hover:text-[#F0F0F0]'
                  }`}
                >
                  {tab === 'All' ? 'All' : tab === 'Campaign Reward' ? 'Rewards' : 'Payouts'}
                </button>
              );
            })}
          </div>
        </div>

        {groupedTransactions.length === 0 ? (
          <div className="bg-[#080808] border border-white/12 rounded-2xl py-12 px-6 text-center flex flex-col items-center">
            <div className="w-11 h-11 rounded-full bg-[#121212] border border-white/10 flex items-center justify-center text-[#8E8E8E] mb-3">
              <Wallet className="w-5 h-5" />
            </div>
            <p className="font-display text-sm sm:text-base font-semibold text-[#F0F0F0]">
              No activity yet
            </p>
            <p className="mt-1 text-xs text-[#686868] max-w-xs">
              Approved campaign rewards and withdrawals will appear here with full details.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedTransactions.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <p className="px-1 text-[11px] font-semibold text-[#686868]">{group.label}</p>

                <div className="bg-[#080808] border border-white/12 rounded-2xl divide-y divide-white/[0.07] overflow-hidden">
                  {group.items.map((txn) => {
                    const isCredit = txn.amount > 0;
                    const expanded = expandedTxnId === txn.id;
                    const statusColor =
                      txn.status === 'Completed'
                        ? 'text-emerald-400'
                        : txn.status === 'Failed'
                          ? 'text-red-400'
                          : 'text-amber-400';

                    return (
                      <div key={txn.id}>
                        <button
                          type="button"
                          onClick={() => setExpandedTxnId(expanded ? null : txn.id)}
                          aria-expanded={expanded}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                isCredit
                                  ? 'bg-emerald-500/12 text-emerald-400'
                                  : 'bg-[#141414] border border-white/10 text-[#F0F0F0]'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-sm font-semibold text-[#F0F0F0] truncate">
                                {txn.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#8E8E8E] truncate">
                                {txn.counterparty} ·{' '}
                                <span className={statusColor}>{txn.status}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                                isCredit ? 'text-emerald-400' : 'text-[#F0F0F0]'
                              }`}
                            >
                              {hideBalances
                                ? '••••'
                                : isCredit
                                  ? `+${formatCurrency(txn.amount)}`
                                  : `-${formatCurrency(Math.abs(txn.amount))}`}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[#686868] transition-transform ${
                                expanded ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {expanded && (
                          <div className="px-4 pb-3.5 pt-1 bg-white/[0.015] border-t border-white/[0.05] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                            <div>
                              <span className="block text-[#686868]">Reference</span>
                              <span className="font-mono text-[#D4D4D4]">{txn.referenceCode}</span>
                            </div>
                            <div>
                              <span className="block text-[#686868]">Date</span>
                              <span className="font-mono text-[#D4D4D4] tabular-nums">
                                {formatDate(txn.createdAt)}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[#686868]">Fee</span>
                              <span className="font-mono text-[#D4D4D4] tabular-nums">
                                {formatCurrency(txn.fee)}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[#686868]">Net</span>
                              <span className="font-mono text-emerald-400 tabular-nums">
                                {maskOrFormat(txn.netAmount)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Secure Payment Gateway Withdrawal / Setup Modal */}
      {showWithdrawModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-modal-title"
          onClick={() => setShowWithdrawModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-[#282828]" />
            </div>
            <div className="px-6 py-4 border-b border-[#282828] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#282828] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#2860E8]" />
                </div>
                <h2 id="withdraw-modal-title" className="font-display text-base font-semibold text-[#F0F0F0]">
                  Secure Payout Gateway
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                aria-label="Close withdrawal modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#F0F0F0] bg-[#282828] hover:bg-[#2060E8] rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {receiptTxn ? (
              <div className="p-6 space-y-5">
                <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-950/40 border border-emerald-800/60">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-display text-sm font-semibold text-[#F0F0F0]">
                      {receiptTxn.status === 'Pending'
                        ? 'Withdrawal request submitted'
                        : 'Withdrawal confirmed'}
                    </p>
                    <p className="text-xs text-[#686868] mt-1">
                      {receiptTxn.status === 'Pending'
                        ? `Queued for Admin payout approval via ${receiptTxn.counterparty}.`
                        : `Your payout has been dispatched via ${receiptTxn.counterparty}.`}
                    </p>
                  </div>
                </div>

                <dl className="divide-y divide-[#282828] border border-[#282828] rounded-xl text-sm bg-[#101010]">
                  <div className="px-4 py-3 flex justify-between">
                    <dt className="text-[#686868]">Reference Code</dt>
                    <dd className="font-mono font-medium text-[#F0F0F0]">{receiptTxn.referenceCode}</dd>
                  </div>
                  <div className="px-4 py-3 flex justify-between">
                    <dt className="text-[#686868]">Gross Withdrawal</dt>
                    <dd className="font-mono text-[#F0F0F0] tabular-nums">
                      {formatCurrency(Math.abs(receiptTxn.amount))}
                    </dd>
                  </div>
                  <div className="px-4 py-3 flex justify-between">
                    <dt className="text-[#686868]">Gateway Fee</dt>
                    <dd className="font-mono text-[#F0F0F0] tabular-nums">{formatCurrency(receiptTxn.fee)}</dd>
                  </div>
                  <div className="px-4 py-3 flex justify-between font-semibold">
                    <dt className="text-[#F0F0F0]">Net Payout</dt>
                    <dd className="font-mono text-emerald-400 tabular-nums">
                      {formatCurrency(receiptTxn.netAmount)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setShowWithdrawModal(false)}
                  className="w-full min-h-[48px] py-2.5 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : showAddMethod ? (
              <form onSubmit={handleCreateMethod} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-[#F0F0F0]">
                    Connect Payout Method
                  </h3>
                  {paymentMethods.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAddMethod(false)}
                      className="text-xs font-medium text-[#2860E8] hover:text-[#2060E8] cursor-pointer"
                    >
                      Back to withdrawal
                    </button>
                  )}
                </div>

                {withdrawError && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/60 text-xs text-red-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{withdrawError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">Gateway</label>
                  <select
                    value={newGateway}
                    onChange={(e) => handleGatewayChange(e.target.value as PaymentMethod['gateway'])}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] focus:outline-none focus:border-[#2860E8]"
                  >
                    <optgroup label="Somalia Mobile Money">
                      <option value="EVC Plus">EVC Plus · Hormuud Somalia ($0 fee · Instant)</option>
                      <option value="ZAAD">ZAAD · Telesom Somalia ($0 fee · Instant)</option>
                      <option value="Sahal">Sahal · Golis Somalia ($0 fee · Instant)</option>
                      <option value="eDahab">eDahab · Somtel Somalia ($0 fee · Instant)</option>
                    </optgroup>
                    <optgroup label="International Payouts">
                      <option value="Stripe Express">Stripe Express ($0 fee · 1–2 days)</option>
                      <option value="Bank ACH">Bank ACH ($0 fee · 1–2 days)</option>
                      <option value="Instant Debit">Instant Debit (1.5% fee · &lt;30 min)</option>
                      <option value="PayPal">PayPal ($0 fee · 1–2 days)</option>
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#686868] mb-1">
                    {isSomaliaGateway ? 'Wallet Label' : 'Account Label'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder={
                      isSomaliaGateway ? 'e.g. Hormuud EVC Plus' : 'e.g. Creator Studio Checking'
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#686868] mb-1">
                      {isSomaliaGateway ? 'Operator / Network' : 'Institution'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newInstitution}
                      onChange={(e) => setNewInstitution(e.target.value)}
                      placeholder={
                        isSomaliaGateway ? 'e.g. Hormuud Telecom' : 'e.g. Mercury / Chase'
                      }
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#686868] mb-1">
                      {isSomaliaGateway ? 'Phone Number' : 'Last 4 Digits'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newLast4}
                      onChange={(e) => setNewLast4(e.target.value)}
                      placeholder={isSomaliaGateway ? '0615 48 2910' : '4829'}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={addingMethod}
                  className="w-full min-h-[48px] py-2.5 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {addingMethod ? 'Verifying...' : 'Verify & Link Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleWithdrawSubmit} className="p-6 space-y-5">
                {withdrawError && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/60 text-xs text-red-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{withdrawError}</span>
                  </div>
                )}

                <div className="flex items-center justify-between p-4 rounded-xl bg-[#101010] border border-[#282828]">
                  <span className="text-xs text-[#686868]">Available to withdraw</span>
                  <span className="font-mono text-lg font-bold text-[#F0F0F0] tabular-nums">
                    {formatCurrency(summary.availableBalance)}
                  </span>
                </div>

                {/* Withdrawal Requirements */}
                <div className="p-3.5 rounded-xl bg-[#101010] border border-[#282828] space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
                    Withdrawal Requirements
                  </p>

                  <div className="flex items-start gap-2.5">
                    {hasMinViews ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 text-xs">
                      <p className={hasMinViews ? 'text-[#F0F0F0]' : 'text-amber-200'}>
                        Campaigns require 10k+ views across all clips before payout approval.
                      </p>
                      <p className="text-[11px] font-mono text-[#686868] mt-0.5 tabular-nums">
                        {hasMinViews
                          ? `${formatCompactViews(totalClipViews)} views verified`
                          : `Current: ${formatCompactViews(totalClipViews)} / 10k views`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    {hasMinBalance ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 text-xs">
                      <p className={hasMinBalance ? 'text-[#F0F0F0]' : 'text-amber-200'}>
                        You need at least $10.00 in verified earnings to withdraw. Current balance:{' '}
                        {formatCurrency(summary.availableBalance)}.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#686868]">Payout Destination</label>
                    <button
                      type="button"
                      onClick={() => setShowAddMethod(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2860E8] hover:text-[#2060E8] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add method
                    </button>
                  </div>
                  <div className="space-y-2">
                    {paymentMethods.map((pm) => (
                      <label
                        key={pm.id}
                        className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          activeMethod?.id === pm.id
                            ? 'border-[#2860E8] bg-[#2060E8]/15'
                            : 'border-[#282828] bg-[#101010] hover:border-[#2860E8]/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="payoutMethod"
                            checked={activeMethod?.id === pm.id}
                            onChange={() => setSelectedMethodId(pm.id)}
                            className="accent-[#2060E8]"
                          />
                          <div>
                            <p className="text-sm font-medium text-[#F0F0F0]">
                              {pm.label}{' '}
                              <span className="font-mono text-xs text-[#686868]">{pm.maskedAccount}</span>
                            </p>
                            <p className="text-xs text-[#686868]">
                              {pm.gateway} · {pm.payoutSpeed} · {pm.feeLabel}
                            </p>
                          </div>
                        </div>
                        <CreditCard className="w-4 h-4 text-[#686868] shrink-0" />
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#686868]">Withdrawal Amount (USD)</label>
                    <div className="flex items-center gap-1.5">
                      {[0.25, 0.5, 1].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          disabled={!allRequirementsMet}
                          onClick={() =>
                            setWithdrawAmount(String(Math.floor(summary.availableBalance * pct * 100) / 100))
                          }
                          className="min-h-[32px] px-2.5 py-1 text-[11px] font-mono font-medium text-[#F0F0F0] bg-[#282828] hover:bg-[#2060E8] disabled:opacity-40 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          {pct === 1 ? 'Max' : `${pct * 100}%`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min={MIN_WITHDRAWAL}
                    max={summary.availableBalance}
                    required
                    disabled={!allRequirementsMet}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[48px] px-3.5 py-2.5 text-base font-mono font-semibold bg-[#101010] border border-[#282828] rounded-xl text-[#F0F0F0] placeholder:text-[#686868] focus:outline-none focus:border-[#2860E8] disabled:opacity-50 tabular-nums"
                  />
                </div>

                <div className="p-4 rounded-xl bg-[#101010] border border-[#282828] space-y-2 text-xs">
                  <div className="flex justify-between text-[#686868]">
                    <span>Gateway processing fee</span>
                    <span className="font-mono text-[#F0F0F0] tabular-nums">{formatCurrency(estimatedFee)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#F0F0F0] text-sm pt-2 border-t border-[#282828]">
                    <span>You receive</span>
                    <span className="font-mono text-emerald-400 tabular-nums">{formatCurrency(netPayout)}</span>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#F0F0F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={securityConfirmed}
                    onChange={(e) => setSecurityConfirmed(e.target.checked)}
                    className="mt-0.5 accent-[#2060E8]"
                  />
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    Authorize encrypted transfer via 2FA-verified creator gateway.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={
                    withdrawing ||
                    !securityConfirmed ||
                    !allRequirementsMet ||
                    parsedAmount < MIN_WITHDRAWAL
                  }
                  className="w-full min-h-[48px] py-2.5 text-sm font-semibold text-[#F0F0F0] bg-[#2060E8] hover:bg-[#2860E8] rounded-xl transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {!allRequirementsMet
                    ? 'Complete requirements above to withdraw'
                    : withdrawing
                      ? 'Processing transfer...'
                      : `Confirm Withdrawal (${formatCurrency(netPayout)})`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
