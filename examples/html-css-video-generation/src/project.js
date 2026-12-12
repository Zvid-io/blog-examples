import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./card.css', import.meta.url), 'utf8');
const duration = 6;

export function buildRequest({ shop, order }) {
  // This example only puts a short shop name in a text node.
  if (typeof shop !== 'string' || !/^[A-Za-z0-9 &.'-]{1,18}$/.test(shop) || !shop.trim()) {
    throw new Error('Use 1 to 18 letters, numbers, spaces, ampersands, periods, apostrophes or hyphens for shop.');
  }
  if (typeof order !== 'string' || !/^[0-9]{1,6}$/.test(order)) {
    throw new Error('Supply order as a string of 1 to 6 digits.');
  }
  const label = shop.trim().replaceAll('&', '&amp;');
  const html = `
    <div class="shipment">
      <div class="ticket">
        <div class="shop"><span class="mark"></span>${label}</div>
        <div class="number">Order #${order}</div>
        <div class="stamp">DELIVERY UPDATE</div>
        <div class="route">
          <div class="progress"></div>
          <div class="parcel"><span></span></div>
          <div class="stop"><b></b>Packed</div>
          <div class="stop middle"><b></b>In transit</div>
          <div class="stop last"><b></b>Delivered</div>
        </div>
      </div>
    </div>`;

  return {
    payload: {
      name: 'order-status', resolution: 'custom',
      width: 1280, height: 720, frameRate: 30, duration,
      backgroundColor: '#d9d4f1',
      visuals: [{
        type: 'TEXT', position: 'center-center', width: 1280, height: 720,
        enterBegin: 0, exitEnd: duration, html,
        customCode: { css, animationDuration: duration }
      }]
    }
  };
}
