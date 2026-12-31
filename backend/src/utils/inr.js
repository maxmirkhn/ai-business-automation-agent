function inr(paise) {
  const digits = String(Math.abs(paise)).padStart(3, '0');
  const rupees = Number(digits.slice(0, -2)).toLocaleString('en-IN');
  return (paise < 0 ? '-' : '') + '₹' + rupees + '.' + digits.slice(-2);
}

module.exports = inr;
