import { createSlice } from '@reduxjs/toolkit';

/**
 * Customer cart. One line per medicine + pack (piece or strip).
 * Prices here are only for showing; the server works out the real prices when the order is placed.
 */
const keyOf = (medicineId, unitType) => `${medicineId}:${unitType}`;

const cartSlice = createSlice({
  name: 'cart',
  initialState: { lines: {} },
  reducers: {
    addToCart(state, { payload }) {
      const { medicine: m, unitType = 'piece', quantity = 1 } = payload;
      const key = keyOf(m.id, unitType);
      const per = unitType === 'strip' ? m.perStrip : 1;
      const maxQty = Math.max(1, Math.floor(m.available / per));
      const prev = state.lines[key]?.quantity || 0;
      state.lines[key] = {
        key,
        medicineId: m.id,
        name: m.name,
        generic: m.generic,
        imageUrl: m.imageUrl,
        unitType,
        unitLabel: unitType === 'strip' ? m.strip : m.unit,
        perStrip: m.perStrip,
        unitPrice: unitType === 'strip' ? m.stripPrice : m.piecePrice,
        maxQty,
        quantity: Math.min(maxQty, prev + quantity),
      };
    },
    setCartQty(state, { payload: { key, quantity } }) {
      const line = state.lines[key];
      if (!line) return;
      if (quantity <= 0) delete state.lines[key];
      else line.quantity = Math.min(line.maxQty, quantity);
    },
    removeFromCart(state, { payload: key }) {
      delete state.lines[key];
    },
    cartCleared(state) {
      state.lines = {};
    },
  },
});

export const { addToCart, setCartQty, removeFromCart, cartCleared } = cartSlice.actions;
export const selectCartLines = (s) => Object.values(s.cart.lines);
export const selectCartCount = (s) => Object.values(s.cart.lines).reduce((a, l) => a + l.quantity, 0);
export const selectCartTotal = (s) => Object.values(s.cart.lines).reduce((a, l) => a + l.quantity * l.unitPrice, 0);
export const selectCartQtyFor = (medicineId) => (s) =>
  Object.values(s.cart.lines)
    .filter((l) => l.medicineId === medicineId)
    .reduce((a, l) => a + l.quantity, 0);
export default cartSlice.reducer;
