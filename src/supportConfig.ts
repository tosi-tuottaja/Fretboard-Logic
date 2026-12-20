export interface SupportConfig {
  walletAddress: string;
  network: 'Solana';
  acceptedTokens: 'SOL or USDC';
  altLinkLabel: string;
  altLinkUrl: string;
}

export const supportConfig: SupportConfig = {
  walletAddress: '',
  network: 'Solana',
  acceptedTokens: 'SOL or USDC',
  altLinkLabel: '',
  altLinkUrl: '',
};
