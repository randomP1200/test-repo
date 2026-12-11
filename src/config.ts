// The game is designed on a 640x270 "stage" (about the shape of a phone held sideways).
// The canvas is twice that size and the camera zooms 2x, so text and shapes stay sharp.
export const STAGE_W = 640;
export const STAGE_H = 270;
export const RENDER_SCALE = 2;

// The room fills the whole stage; the inventory slides up over it when opened.
export const ROOM_H = STAGE_H;
