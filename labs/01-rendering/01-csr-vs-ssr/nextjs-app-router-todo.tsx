/**
 * Production Next.js App Router scaffold for a modeled banking Account Summary route.
 * Complete TODO 1–4 as practice (reference solution is in notes/01-rendering/01-csr-vs-ssr.md).
 */

import { cookies } from "next/headers";

interface AccountSummary {
  accountId: string;
  availableBalance: number;
  currency: string;
}

interface Transaction {
  id: string;
  merchant: string;
  amount: number;
  createdAtIso: string;
}

// TODO 1: Explicitly opt this route out of static prerendering.
// export const dynamic = ...;

async function fetchAccount(sessionToken: string): Promise<AccountSummary> {
  // TODO 2: Prevent sensitive banking data from being cached on the server/CDN.
  const res = await fetch(`${process.env.CORE_BANKING_API_URL}/accounts/primary`, {
    headers: { Authorization: `Bearer ${sessionToken}` },
    // cache: ...
  });
  if (!res.ok) throw new Error(`Account API failed: ${res.status}`);
  return res.json();
}

async function fetchTransactions(sessionToken: string): Promise<Transaction[]> {
  const res = await fetch(`${process.env.CORE_BANKING_API_URL}/transactions?limit=5`, {
    headers: { Authorization: `Bearer ${sessionToken}` },
    // cache: ...
  });
  if (!res.ok) throw new Error(`Transactions API failed: ${res.status}`);
  return res.json();
}

export default async function AccountsPage() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("session")?.value ?? "";

  // TODO 3: Fix this sequential waterfall so both requests run in parallel.
  const account = await fetchAccount(sessionToken);
  const transactions = await fetchTransactions(sessionToken);

  return (
    <main>
      <h1>
        Account {account.accountId}: {account.currency}{" "}
        {account.availableBalance.toLocaleString("en-IN")}
      </h1>
      <ul>
        {transactions.map((tx) => (
          <li key={tx.id}>
            {tx.merchant} — {tx.amount}{" "}
            <span>
              {/* TODO 4: Format with explicit timeZone to avoid UTC vs IST hydration mismatch */}
              {new Date(tx.createdAtIso).toLocaleDateString()}
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
