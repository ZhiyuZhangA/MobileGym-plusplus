import { useAlipayStore, type AlipayStoreState } from './state';
import { enrichTransferRecord } from './utils/bills';

type Wallet = Pick<AlipayStoreState, 'bankCards' | 'huabei' | 'huabeiDebt' | 'yuebao' | 'transferRecords' | 'billSearchHistory' | 'contacts' | 'chatHistory' | 'conversations'> & {
  balance: number;
  paymentPassword: string;
};

// UI-only inferred labels on historical bills must not be saved as edits.
const originals = new WeakMap<object, Wallet['transferRecords'][number]>();

export function applyAlipayState({ balance, paymentPassword, transferRecords, ...state }: Wallet) {
  useAlipayStore.setState(current => ({
    ...state,
    balance: { ...current.balance, total: balance },
    userInfo: { ...current.userInfo, paymentPassword },
    transferRecords: transferRecords.map(row => {
      const bill = enrichTransferRecord(row, state.bankCards);
      originals.set(bill, row);
      return bill;
    }),
  }));
}

export function readAlipayState(): Wallet {
  const { userInfo, balance, bankCards, yuebao, huabei, huabeiDebt, contacts, chatHistory, conversations, transferRecords, billSearchHistory } = useAlipayStore.getState();
  return { paymentPassword: userInfo.paymentPassword, balance: balance.total, bankCards, yuebao, huabei, huabeiDebt, contacts, chatHistory, conversations,
    transferRecords: transferRecords.map(bill => originals.get(bill) ?? bill), billSearchHistory };
}
