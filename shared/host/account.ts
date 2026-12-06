import { eveHost } from "./index";

export const useCommunities = () => eveHost().account.useCommunities();
export const useChannel = (channelId: string | undefined) => eveHost().account.useChannel(channelId);
export const useConnectionProviders = () => eveHost().account.useConnectionProviders();
export const useGamingPreferences = (enabled?: boolean) => eveHost().account.useGamingPreferences(enabled);
export const useCurrentUserId = () => eveHost().account.useCurrentUserId();
export const connectInWindow = (start: () => Promise<{ authorizationUrl: string }>) => eveHost().account.connectInWindow(start);
export const startEveStandings = () => eveHost().account.startEveStandings();
export const connectsOnlyInBrowser = (provider: string) => eveHost().account.connectsOnlyInBrowser(provider);
