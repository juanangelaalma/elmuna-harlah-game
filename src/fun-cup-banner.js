const button = document.querySelector('#print-banner');
const logo = document.querySelector('.banner-logo');
const status = document.querySelector('.banner-status');

button.addEventListener('click', async () => {
  button.disabled = true;
  status.textContent = '';
  try {
    await Promise.all([document.fonts.ready, logo.decode()]);
    window.print();
  } catch {
    status.textContent = 'Dialog cetak belum dapat dibuka. Gunakan menu Cetak browser untuk menyimpan PDF.';
  } finally {
    button.disabled = false;
  }
});
