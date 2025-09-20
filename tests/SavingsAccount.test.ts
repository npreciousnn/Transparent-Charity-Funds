import { describe, it, expect, beforeEach } from "vitest";

const ERR_NOT_AUTHORIZED = 401;
const ERR_INVALID_CHARITY_ID = 402;
const ERR_INVALID_ALLOCATION = 403;
const ERR_INSUFFICIENT_BALANCE = 404;
const ERR_INVALID_AMOUNT = 405;
const ERR_ALLOCATION_SUM_NOT_100 = 406;
const ERR_CHARITY_NOT_FOUND = 407;
const ERR_WITHDRAWAL_NOT_ALLOWED = 408;
const ERR_INVALID_BUCKET = 409;
const ERR_ALREADY_INITIALIZED = 410;
const ERR_NOT_INITIALIZED = 411;
const ERR_INVALID_PERCENTAGE = 412;
const ERR_MAX_BUCKETS_EXCEEDED = 413;
const ERR_INVALID_TIMESTAMP = 414;
const ERR_PAUSED = 415;
const ERR_INVALID_RECIPIENT = 416;
const ERR_TRANSFER_FAILED = 417;
const ERR_LOG_FAILED = 418;
const ERR_INVALID_STATUS = 419;
const ERR_MAX_CHARITIES_EXCEEDED = 420;

interface CharityAccount {
  owner: string;
  totalBalance: number;
  status: boolean;
  creationTime: number;
}

interface Allocation {
  percentage: number;
  balance: number;
}

interface WithdrawalLog {
  amount: number;
  bucket: string;
  recipient: string;
  timestamp: number;
  description: string;
}

interface DepositLog {
  amount: number;
  donor: string;
  timestamp: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class SavingsAccountMock {
  state: {
    contractOwner: string;
    nextCharityId: number;
    paused: boolean;
    charityAccounts: Map<number, CharityAccount>;
    allocations: Map<string, Allocation>;
    withdrawalLogs: Map<string, WithdrawalLog>;
    depositLogs: Map<string, DepositLog>;
    logCounter: number;
  } = {
    contractOwner: "ST1OWNER",
    nextCharityId: 0,
    paused: false,
    charityAccounts: new Map(),
    allocations: new Map(),
    withdrawalLogs: new Map(),
    depositLogs: new Map(),
    logCounter: 0,
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  stxTransfers: Array<{ amount: number; from: string; to: string }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      contractOwner: "ST1OWNER",
      nextCharityId: 0,
      paused: false,
      charityAccounts: new Map(),
      allocations: new Map(),
      withdrawalLogs: new Map(),
      depositLogs: new Map(),
      logCounter: 0,
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.stxTransfers = [];
  }

  createCharityAccount(): Result<number> {
    if (this.state.nextCharityId >= 1000) return { ok: false, value: ERR_MAX_CHARITIES_EXCEEDED };
    const id = this.state.nextCharityId;
    this.state.charityAccounts.set(id, {
      owner: this.caller,
      totalBalance: 0,
      status: true,
      creationTime: this.blockHeight,
    });
    this.state.nextCharityId++;
    return { ok: true, value: id };
  }

  setAllocations(charityId: number, bucketList: Array<{ bucket: string; percentage: number }>): Result<boolean> {
    const account = this.state.charityAccounts.get(charityId);
    if (!account) return { ok: false, value: ERR_CHARITY_NOT_FOUND };
    if (account.owner !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.state.paused) return { ok: false, value: ERR_PAUSED };
    if (bucketList.length > 10) return { ok: false, value: ERR_MAX_BUCKETS_EXCEEDED };
    let sum = 0;
    for (const item of bucketList) {
      const { bucket, percentage } = item;
      if (!["programs", "operations", "reserves", "emergencies"].includes(bucket)) return { ok: false, value: ERR_INVALID_BUCKET };
      if (percentage < 0 || percentage > 100) return { ok: false, value: ERR_INVALID_PERCENTAGE };
      this.state.allocations.set(`${charityId}-${bucket}`, { percentage, balance: 0 });
      sum += percentage;
    }
    if (sum !== 100) return { ok: false, value: ERR_ALLOCATION_SUM_NOT_100 };
    return { ok: true, value: true };
  }

  deposit(charityId: number, amount: number): Result<number> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (!this.state.charityAccounts.has(charityId)) return { ok: false, value: ERR_CHARITY_NOT_FOUND };
    if (this.state.paused) return { ok: false, value: ERR_PAUSED };
    this.stxTransfers.push({ amount, from: this.caller, to: "contract" });
    const account = this.state.charityAccounts.get(charityId)!;
    account.totalBalance += amount;
    const logId = this.state.logCounter;
    this.state.depositLogs.set(`${charityId}-${logId}`, { amount, donor: this.caller, timestamp: this.blockHeight });
    this.state.logCounter++;
    return { ok: true, value: amount };
  }

  withdraw(charityId: number, bucket: string, amount: number, recipient: string, description: string): Result<number> {
    const account = this.state.charityAccounts.get(charityId);
    if (!account) return { ok: false, value: ERR_CHARITY_NOT_FOUND };
    if (account.owner !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (!["programs", "operations", "reserves", "emergencies"].includes(bucket)) return { ok: false, value: ERR_INVALID_BUCKET };
    if (this.state.paused) return { ok: false, value: ERR_PAUSED };
    const allocKey = `${charityId}-${bucket}`;
    const alloc = this.state.allocations.get(allocKey);
    if (!alloc || alloc.balance < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    alloc.balance -= amount;
    account.totalBalance -= amount;
    this.stxTransfers.push({ amount, from: "contract", to: recipient });
    const logId = this.state.logCounter;
    this.state.withdrawalLogs.set(`${charityId}-${logId}`, { amount, bucket, recipient, timestamp: this.blockHeight, description });
    this.state.logCounter++;
    return { ok: true, value: amount };
  }

  pauseContract(): Result<boolean> {
    if (this.caller !== this.state.contractOwner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.paused = true;
    return { ok: true, value: true };
  }

  unpauseContract(): Result<boolean> {
    if (this.caller !== this.state.contractOwner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.paused = false;
    return { ok: true, value: true };
  }

  getCharityAccount(charityId: number): CharityAccount | undefined {
    return this.state.charityAccounts.get(charityId);
  }

  getAllocation(charityId: number, bucket: string): Allocation | undefined {
    return this.state.allocations.get(`${charityId}-${bucket}`);
  }

  getWithdrawalLog(charityId: number, logId: number): WithdrawalLog | undefined {
    return this.state.withdrawalLogs.get(`${charityId}-${logId}`);
  }

  getDepositLog(charityId: number, logId: number): DepositLog | undefined {
    return this.state.depositLogs.get(`${charityId}-${logId}`);
  }

  getTotalBalance(charityId: number): Result<number> {
    const account = this.state.charityAccounts.get(charityId);
    return { ok: true, value: account ? account.totalBalance : 0 };
  }

  getContractPaused(): Result<boolean> {
    return { ok: true, value: this.state.paused };
  }

  updateStatus(charityId: number, newStatus: boolean): Result<boolean> {
    const account = this.state.charityAccounts.get(charityId);
    if (!account) return { ok: false, value: ERR_CHARITY_NOT_FOUND };
    if (account.owner !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    account.status = newStatus;
    return { ok: true, value: true };
  }
}

describe("SavingsAccount", () => {
  let contract: SavingsAccountMock;

  beforeEach(() => {
    contract = new SavingsAccountMock();
    contract.reset();
  });

  it("creates a charity account successfully", () => {
    const result = contract.createCharityAccount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const account = contract.getCharityAccount(0);
    expect(account?.owner).toBe("ST1TEST");
    expect(account?.totalBalance).toBe(0);
    expect(account?.status).toBe(true);
  });

  it("sets allocations successfully", () => {
    contract.createCharityAccount();
    const bucketList = [
      { bucket: "programs", percentage: 70 },
      { bucket: "operations", percentage: 20 },
      { bucket: "reserves", percentage: 10 },
    ];
    const result = contract.setAllocations(0, bucketList);
    expect(result.ok).toBe(true);
    const alloc = contract.getAllocation(0, "programs");
    expect(alloc?.percentage).toBe(70);
    expect(alloc?.balance).toBe(0);
  });

  it("rejects allocations sum not 100", () => {
    contract.createCharityAccount();
    const bucketList = [
      { bucket: "programs", percentage: 50 },
      { bucket: "operations", percentage: 30 },
    ];
    const result = contract.setAllocations(0, bucketList);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALLOCATION_SUM_NOT_100);
  });

  it("deposits successfully", () => {
    contract.createCharityAccount();
    const result = contract.deposit(0, 1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1000);
    const account = contract.getCharityAccount(0);
    expect(account?.totalBalance).toBe(1000);
    const log = contract.getDepositLog(0, 0);
    expect(log?.amount).toBe(1000);
    expect(log?.donor).toBe("ST1TEST");
  });

  it("rejects withdraw with insufficient balance", () => {
    contract.createCharityAccount();
    contract.setAllocations(0, [{ bucket: "programs", percentage: 100 }]);
    const result = contract.withdraw(0, "programs", 100, "ST2RECIP", "Test");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("pauses and unpauses contract", () => {
    contract.caller = "ST1OWNER";
    const pauseResult = contract.pauseContract();
    expect(pauseResult.ok).toBe(true);
    const paused = contract.getContractPaused();
    expect(paused.value).toBe(true);
    const unpauseResult = contract.unpauseContract();
    expect(unpauseResult.ok).toBe(true);
    const unpaused = contract.getContractPaused();
    expect(unpaused.value).toBe(false);
  });

  it("updates status successfully", () => {
    contract.createCharityAccount();
    const result = contract.updateStatus(0, false);
    expect(result.ok).toBe(true);
    const account = contract.getCharityAccount(0);
    expect(account?.status).toBe(false);
  });

  it("gets total balance", () => {
    contract.createCharityAccount();
    contract.deposit(0, 1000);
    const result = contract.getTotalBalance(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1000);
  });
});