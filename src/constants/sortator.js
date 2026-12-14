import { Dimensions } from 'react-native';

export const STORAGE_KEY = '@sortator_state_v11';
export const FETCH_PAGE_SIZE = 250;
export const SAVE_EVERY_N = 8;
export const PREFETCH_AHEAD = 6;
export const LAST_24H_MS = 24 * 60 * 60 * 1000;

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export { SCREEN_WIDTH, SCREEN_HEIGHT };
export const CARD_BLOCK_HEIGHT = Math.min(Math.max(SCREEN_HEIGHT * 0.48, 300), 460);
export const SWIPE_THRESHOLD_X = SCREEN_WIDTH * 0.25;
export const SWIPE_THRESHOLD_Y = SCREEN_HEIGHT * 0.14;
export const THUMB_SIZE = (SCREEN_WIDTH - 48) / 3;
export const MONTH_CARD_COLORS = ['#C8E6C9', '#E6C6CE', '#DCC6B4', '#E2DEC0'];