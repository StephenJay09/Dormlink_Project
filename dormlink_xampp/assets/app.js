function toggleSidebar(open) {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('sidebarBackdrop');
  if (!sb || !bd) return;
  sb.classList.toggle('open', open);
  bd.classList.toggle('open', open);
}

function toggleNotif() {
  const panel = document.getElementById('notifPanel');
  if (panel) panel.classList.toggle('open');
}

document.addEventListener('click', function (e) {
  const panel = document.getElementById('notifPanel');
  if (panel && panel.classList.contains('open')) {
    if (!e.target.closest('.notif-wrap')) {
      panel.classList.remove('open');
    }
  }
});

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
  }
});

function openFilePreview(title, url, ext) {
  const titleEl = document.getElementById('previewTitle');
  const openLink = document.getElementById('previewOpenLink');
  const dlLink = document.getElementById('previewDownloadLink');
  const box = document.getElementById('previewContainer');
  if (!box) return;

  titleEl.textContent = title;
  openLink.href = url;
  dlLink.href = url + '&download=1';

  const isPdf = (ext || '').toLowerCase() === 'pdf' || url.toLowerCase().includes('.pdf');
  if (isPdf) {
    box.innerHTML = '<iframe src="' + url + '" title="Preview"></iframe>';
  } else {
    box.innerHTML = '<img src="' + url + '" alt="Preview" />';
  }
  openModal('filePreviewModal');
}
