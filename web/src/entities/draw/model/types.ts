export interface Preferences {
  wishes: string;
  budget: number;
  giftUrl: string;
}

export interface DrawStatus {
  stage: 'registration' | 'drawn' | 'insufficient';
  closesAt: string;
  serverTime: string;
  averageBudget: number | null;
}

export interface Recipient {
  name: string;
  wishes: string;
  giftUrl: string;
}
