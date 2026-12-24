    </main>
  </div>
</div>

<!-- Shared File Preview Modal -->
<div class="modal-overlay" id="filePreviewModal" onclick="if(event.target===this) closeModal('filePreviewModal')">
  <div class="modal modal-xl">
    <div class="modal-head">
      <div>
        <h3 id="previewTitle">Document Preview</h3>
      </div>
      <button type="button" class="modal-close" onclick="closeModal('filePreviewModal')">&times;</button>
    </div>
    <div class="modal-body">
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:10px;">
        <a id="previewOpenLink" href="#" target="_blank" class="btn btn-outline btn-sm">Open in New Tab</a>
        <a id="previewDownloadLink" href="#" download class="btn btn-primary btn-sm">Download</a>
      </div>
      <div id="previewContainer" class="preview-box"></div>
    </div>
  </div>
</div>

<script src="assets/app.js"></script>
</body>
</html>
