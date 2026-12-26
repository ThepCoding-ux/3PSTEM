(function (host) {
  'use strict';

  function num(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  // Inverse Demand: Pd(Q) = (aD + shiftD) - bD * Q
  // Inverse Supply: Ps(Q) = (aS - shiftS) + bS * Q
  // Note: shiftD > 0 shifts demand RIGHT (higher WTP); shiftS > 0 shifts supply RIGHT (lower MC)
  function solveMarket(params = {}) {
    const aD = Math.max(10, num(params.aD, 100));
    const bD = Math.max(0.2, num(params.bD, 2));
    const aS = Math.max(0, num(params.aS, 10));
    const bS = Math.max(0.2, num(params.bS, 1));
    const shiftD = num(params.shiftD, 0);
    const shiftS = num(params.shiftS, 0);
    const tax = num(params.tax, 0); // positive = per-unit tax, negative = per-unit subsidy
    const priceControl = params.priceControl || 'none'; // none | ceiling | floor
    const controlPrice = num(params.controlPrice, 40);

    const effAD = aD + shiftD;
    const effAS = aS - shiftS;

    const eqQ = Math.max(0, (effAD - effAS) / (bD + bS));
    const eqP = Math.max(0, effAD - bD * eqQ);

    const qdAt = p => Math.max(0, (effAD - p) / bD);
    const qsAt = p => Math.max(0, (p - effAS) / bS);
    const pdAt = q => effAD - bD * q;
    const psAt = q => effAS + bS * q;

    const elasticityD = eqP > 0 && eqQ > 0 ? (-1 / bD) * (eqP / eqQ) : 0;
    const elasticityS = eqP > 0 && eqQ > 0 ? (1 / bS) * (eqP / eqQ) : 0;

    let tradedQ = eqQ;
    let buyerP = eqP;
    let sellerP = eqP;
    let govRevenue = 0;
    let shortage = 0;
    let surplus = 0;
    let controlBinding = false;
    let dwl = 0;
    let cs = 0;
    let ps = 0;
    let buyerBurden = 0;
    let sellerBurden = 0;

    if (priceControl === 'ceiling' && controlPrice < eqP) {
      controlBinding = true;
      const qd = qdAt(controlPrice);
      const qs = qsAt(controlPrice);
      tradedQ = Math.min(eqQ, qs);
      shortage = Math.max(0, qd - qs);
      buyerP = controlPrice;
      sellerP = controlPrice;
      const pHigh = pdAt(tradedQ);
      cs = 0.5 * (effAD - pHigh) * tradedQ + (pHigh - controlPrice) * tradedQ;
      ps = 0.5 * Math.max(0, controlPrice - effAS) * tradedQ;
      dwl = 0.5 * (eqQ - tradedQ) * Math.max(0, pHigh - psAt(tradedQ));
    } else if (priceControl === 'floor' && controlPrice > eqP) {
      controlBinding = true;
      const qd = qdAt(controlPrice);
      const qs = qsAt(controlPrice);
      tradedQ = Math.min(eqQ, qd);
      surplus = Math.max(0, qs - qd);
      buyerP = controlPrice;
      sellerP = controlPrice;
      const pLow = psAt(tradedQ);
      cs = 0.5 * Math.max(0, effAD - controlPrice) * tradedQ;
      ps = 0.5 * Math.max(0, pLow - effAS) * tradedQ + (controlPrice - pLow) * tradedQ;
      dwl = 0.5 * (eqQ - tradedQ) * Math.max(0, pdAt(tradedQ) - pLow);
    } else if (Math.abs(tax) > 1e-9) {
      tradedQ = Math.max(0, (effAD - effAS - tax) / (bD + bS));
      buyerP = pdAt(tradedQ);
      sellerP = psAt(tradedQ);
      govRevenue = tax * tradedQ;
      cs = 0.5 * Math.max(0, effAD - buyerP) * tradedQ;
      ps = 0.5 * Math.max(0, sellerP - effAS) * tradedQ;
      dwl = 0.5 * Math.abs(eqQ - tradedQ) * Math.abs(tax);
      buyerBurden = Math.max(0, buyerP - eqP);
      sellerBurden = Math.max(0, eqP - sellerP);
    } else {
      cs = 0.5 * Math.max(0, effAD - eqP) * eqQ;
      ps = 0.5 * Math.max(0, eqP - effAS) * eqQ;
      dwl = 0;
    }

    const totalWelfare = cs + ps + govRevenue;

    return {
      aD, bD, aS, bS, shiftD, shiftS, effAD, effAS, tax,
      priceControl, controlPrice, controlBinding,
      eqQ, eqP, tradedQ, buyerP, sellerP,
      cs, ps, govRevenue, dwl, totalWelfare,
      shortage, surplus, buyerBurden, sellerBurden,
      elasticityD, elasticityS,
      pdAt, psAt, qdAt, qsAt
    };
  }

  const ECON_PRESETS = [
    { id: 'free', label: 'ดุลยภาพเสรี', params: { shiftD: 0, shiftS: 0, tax: 0, priceControl: 'none', controlPrice: 40 } },
    { id: 'demand_boom', label: 'อุปสงค์พุ่ง (+30)', params: { shiftD: 30, shiftS: 0, tax: 0, priceControl: 'none', controlPrice: 40 } },
    { id: 'supply_shock', label: 'ต้นทุนสูงขึ้น (-20)', params: { shiftD: 0, shiftS: -20, tax: 0, priceControl: 'none', controlPrice: 40 } },
    { id: 'unit_tax', label: 'ภาษีต่อหน่วย +15', params: { shiftD: 0, shiftS: 0, tax: 15, priceControl: 'none', controlPrice: 40 } },
    { id: 'ceiling', label: 'เพดานราคา (25)', params: { shiftD: 0, shiftS: 0, tax: 0, priceControl: 'ceiling', controlPrice: 25 } },
    { id: 'floor', label: 'ราคาขั้นต่ำ (55)', params: { shiftD: 0, shiftS: 0, tax: 0, priceControl: 'floor', controlPrice: 55 } }
  ];

  const ECON_DEPTH_NOTES = {
    L1_BASIC: 'จุดที่เส้นอุปสงค์ (D) ตัดกับเส้นอุปทาน (S) คือจุดดุลยภาพ ที่ผู้ซื้อและผู้ขายตกลงราคาและปริมาณได้พอดี',
    L2_HS: 'การ shift เส้น D/S ทำให้จุดดุลยภาพใหม่เปลี่ยนไป ส่วนเพดานราคาต่ำกว่าดุลยภาพทำให้เกิดสินค้าขาดตลาด (Shortage) และราคาขั้นต่ำสูงกว่าดุลยภาพทำให้เกิดสินค้าล้นตลาด (Surplus)',
    L3_OLYMPIAD: 'ภาระภาษีต่อหน่วย (Tax Incidence) ตกอยู่กับฝั่งที่มีความยืดหยุ่นน้อยกว่า (เส้นชันกว่า) และก่อให้เกิด Harberger Triangle หรือ Deadweight Loss = 0.5 * |t| * |Delta Q|',
    L4_UNI: 'Competitive Equilibrium ให้ค่า Total Welfare (CS + PS) สูงสุดตาม First Welfare Theorem การแทรกแซงราคาหรือภาษีแบบ lump-sum ไม่เท่ากันจะลด Allocative Efficiency'
  };

  const api = { solveMarket, ECON_PRESETS, ECON_DEPTH_NOTES };
  host.StemEconLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
