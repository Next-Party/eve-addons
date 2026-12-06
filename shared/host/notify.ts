import { eveHost } from "./index";

export const playNotificationSound = () => eveHost().notify.playNotificationSound();
export const desktopPermission = () => eveHost().notify.desktopPermission();
export const requestDesktopPermission = () => eveHost().notify.requestDesktopPermission();
