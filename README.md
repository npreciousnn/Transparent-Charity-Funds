# 🌟 Transparent Charity Funds

Welcome to a revolutionary way to make charity donations truly transparent! This Web3 project on the Stacks blockchain creates decentralized savings accounts for charities, where every donation, allocation, and expenditure is publicly verifiable. No more black-box charities—donors can see exactly how funds are used, building trust and accountability in the nonprofit world.

## ✨ Features

🔒 Secure, on-chain savings accounts for charities  
📊 Real-time visibility into fund allocations (e.g., percentages for programs, admin, emergencies)  
💸 Trackable donations with immutable receipts  
🗳️ Governance for proposing and voting on fund reallocations  
📝 Auditable expenditure logs with proof-of-use  
🚫 Anti-fraud mechanisms to prevent unauthorized withdrawals  
🔍 Public dashboards for anyone to verify fund flows  
✅ Integration with oracles for real-world spend verification  

## 🛠 How It Works

This project uses 8 smart contracts written in Clarity to handle everything from charity registration to fund tracking. Here's a high-level overview:

- **CharityRegistry.clar**: Registers charities with verified details (e.g., name, mission, admin principals).  
- **DonationHandler.clar**: Manages incoming donations, issuing receipts and directing funds to savings accounts.  
- **SavingsAccount.clar**: Core contract for holding funds in escrow, with predefined allocation buckets (e.g., 70% programs, 20% operations, 10% reserves).  
- **AllocationManager.clar**: Allows charities to set or update allocation rules, with transparency logs.  
- **GovernanceVoting.clar**: Enables token holders (donors) to vote on major changes, like reallocations or charity approvals.  
- **ExpenditureTracker.clar**: Records spends with attached proofs (e.g., hashes of receipts), ensuring funds match allocations.  
- **WithdrawalController.clar**: Enforces rules for withdrawals, requiring multi-sig or oracle verification for large amounts.  
- **AuditLogger.clar**: Maintains an immutable log of all transactions for public auditing.  

**For Charities**  
- Register your organization via CharityRegistry.  
- Set up a savings account with initial allocations.  
- Receive donations automatically routed to your account.  
- Propose expenditures through ExpenditureTracker—attach proof hashes for transparency.  
- Use GovernanceVoting for community-approved changes.  

Boom! Your charity is now fully transparent and donor-trusted.  

**For Donors**  
- Donate via DonationHandler—get an on-chain receipt.  
- View allocations and balances in real-time using SavingsAccount queries.  
- Participate in votes on GovernanceVoting to influence fund use.  
- Verify spends with AuditLogger and ExpenditureTracker.  

Instant peace of mind!  

**For Auditors/Verifiers**  
- Query any charity's details from CharityRegistry.  
- Check fund flows and logs via AuditLogger.  
- Use verify-expenditure in ExpenditureTracker to confirm proofs match allocations.  

That's it! Full transparency at your fingertips.