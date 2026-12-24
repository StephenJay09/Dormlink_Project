<?php
// =====================================================================
// Pure-PHP Minimal PDF 1.4 Report Generator (Zero Composer Dependencies)
// Used for FR-51: Export Generated Reports as PDF
// =====================================================================

class SimplePDF {
    private array $pages = [];
    private string $current = '';
    private float $pageWidth = 595.28;  // A4 width (pt)
    private float $pageHeight = 841.89; // A4 height (pt)

    public function __construct() {
        $this->addPage();
    }

    public function addPage(): void {
        if ($this->current !== '') {
            $this->pages[] = $this->current;
        }
        $this->current = '';
    }

    private function esc(string $text): string {
        $clean = preg_replace('/[^\x20-\x7E]/', ' ', $text);
        $clean = str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $clean);
        return $clean;
    }

    public function rectFill(float $x, float $yTop, float $w, float $h, float $r, float $g, float $b): void {
        $y = $this->pageHeight - $yTop - $h;
        $this->current .= sprintf("q %.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f Q\n", $r, $g, $b, $x, $y, $w, $h);
    }

    public function line(float $x1, float $yTop1, float $x2, float $yTop2, float $r = 0.88, float $g = 0.91, float $b = 0.94): void {
        $y1 = $this->pageHeight - $yTop1;
        $y2 = $this->pageHeight - $yTop2;
        $this->current .= sprintf("q %.3f %.3f %.3f RG 0.6 w %.2f %.2f m %.2f %.2f l S Q\n", $r, $g, $b, $x1, $y1, $x2, $y2);
    }

    public function text(float $x, float $yTop, string $str, float $size = 10, bool $bold = false, float $r = 0.06, float $g = 0.09, float $b = 0.16): void {
        $font = $bold ? '/F2' : '/F1';
        $y = $this->pageHeight - $yTop - $size;
        $this->current .= sprintf("BT %s %.2f Tf %.3f %.3f %.3f rg %.2f %.2f Td (%s) Tj ET\n", $font, $size, $r, $g, $b, $x, $y, $this->esc($str));
    }

    public function renderReport(string $title, string $metaLine, string $summaryLine, array $columns, array $rows, string $filename): void {
        $this->drawHeader($title, $metaLine, $summaryLine);
        $y = 186;
        $this->drawTableHeader($columns, $y);
        $y += 24;

        if (empty($rows)) {
            $this->text(44, $y + 8, 'No records found for the selected filter criteria.', 9.5, false, 0.39, 0.45, 0.55);
        } else {
            foreach ($rows as $row) {
                if ($y > 780) {
                    $this->addPage();
                    $y = 48;
                    $this->drawTableHeader($columns, $y);
                    $y += 24;
                }
                $x = 44;
                foreach ($columns as $i => $col) {
                    $val = (string)($row[$i] ?? '');
                    $maxChars = max(5, (int)floor($col['width'] / 4.8));
                    if (strlen($val) > $maxChars) {
                        $val = substr($val, 0, $maxChars - 2) . '..';
                    }
                    $this->text($x + 4, $y + 5, $val, 8.5, false, 0.08, 0.11, 0.18);
                    $x += $col['width'];
                }
                $y += 20;
                $this->line(44, $y, 551, $y, 0.89, 0.91, 0.94);
            }
        }

        // Footer on final page
        $this->text(44, 808, 'DORMLINK  |  IT353A BSIT 3C  |  Group 1 - DYNAMITE  |  Generated from XAMPP MySQL', 7.5, false, 0.58, 0.64, 0.72);
        $this->output($filename);
    }

    private function drawHeader(string $title, string $metaLine, string $summaryLine): void {
        $this->rectFill(0, 0, $this->pageWidth, 78, 0.063, 0.141, 0.239);
        $this->text(44, 18, 'DORMLINK', 20, true, 1, 1, 1);
        $this->text(44, 46, 'Integrated Dormitory Management and Student Accommodation System', 9.5, false, 0.80, 0.84, 0.88);
        $this->text(44, 98, $title, 15, true, 0.06, 0.09, 0.16);
        $this->text(44, 122, $metaLine, 8.8, false, 0.28, 0.33, 0.41);
        $this->line(44, 142, 551, 142, 0.88, 0.91, 0.94);
        $this->text(44, 154, $summaryLine, 9.5, true, 0.118, 0.227, 0.373);
    }

    private function drawTableHeader(array $columns, float $y): void {
        $this->rectFill(44, $y, 507, 22, 0.945, 0.961, 0.976);
        $x = 44;
        foreach ($columns as $col) {
            $this->text($x + 4, $y + 6, $col['label'], 8.2, true, 0.20, 0.25, 0.33);
            $x += $col['width'];
        }
    }

    private function output(string $filename): void {
        if ($this->current !== '') {
            $this->pages[] = $this->current;
        }

        $objects = [];
        $addObj = function (string $content) use (&$objects): int {
            $objects[] = $content;
            return count($objects);
        };

        $catalogId = $addObj('');
        $pagesId = $addObj('');
        $font1Id = $addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
        $font2Id = $addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

        $pageIds = [];
        foreach ($this->pages as $stream) {
            $len = strlen($stream);
            $contentId = $addObj("<< /Length {$len} >>\nstream\n{$stream}\nendstream");
            $pageIds[] = $addObj(
                "<< /Type /Page /Parent {$pagesId} 0 R /MediaBox [0 0 595.28 841.89] "
                . "/Resources << /Font << /F1 {$font1Id} 0 R /F2 {$font2Id} 0 R >> >> "
                . "/Contents {$contentId} 0 R >>"
            );
        }

        $kids = implode(' ', array_map(fn($id) => "{$id} 0 R", $pageIds));
        $objects[$pagesId - 1] = "<< /Type /Pages /Kids [{$kids}] /Count " . count($pageIds) . " >>";
        $objects[$catalogId - 1] = "<< /Type /Catalog /Pages {$pagesId} 0 R >>";

        $pdf = "%PDF-1.4\n";
        $offsets = [0];
        foreach ($objects as $i => $obj) {
            $offsets[] = strlen($pdf);
            $pdf .= ($i + 1) . " 0 obj\n{$obj}\nendobj\n";
        }
        $xrefPos = strlen($pdf);
        $count = count($objects) + 1;
        $pdf .= "xref\n0 {$count}\n0000000000 65535 f \n";
        for ($i = 1; $i < $count; $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
        }
        $pdf .= "trailer\n<< /Size {$count} /Root {$catalogId} 0 R >>\nstartxref\n{$xrefPos}\n%%EOF\n";

        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9._-]/', '_', $filename) . '"');
        header('Content-Length: ' . strlen($pdf));
        echo $pdf;
        exit;
    }
}
