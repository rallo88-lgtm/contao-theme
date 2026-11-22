<?php

namespace Rallo\ContaoTheme\Controller\ContentElement;

use Contao\ContentModel;
use Contao\CoreBundle\Controller\ContentElement\AbstractContentElementController;
use Contao\CoreBundle\DependencyInjection\Attribute\AsContentElement;
use Contao\CoreBundle\Twig\FragmentTemplate;
use Contao\File;
use Contao\FilesModel;
use Contao\StringUtil;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * RCT Maß-Bild (v1.7.42): freigestelltes Bild mit senkrechtem Maßband (Ø/Höhe/Länge/Breite in mm),
 * optional Gewicht und ein Begleittext im Hero-Look (Overline, h2, zweite Zeile, Text).
 * Gedacht u. a. für Werkstücke im Contao-Inhaltsslider. Das Maßband misst den Umriss
 * (rct-measure.js liest den Alphakanal), nicht den Bildrahmen.
 */
#[AsContentElement(type: 'rct_measure', category: 'rct', template: 'content_element/rct_measure')]
class RctMeasureController extends AbstractContentElementController
{
    private const KINDS = ['dia', 'height', 'length', 'width'];

    protected function getResponse(FragmentTemplate $template, ContentModel $model, Request $request): Response
    {
        $de = str_starts_with((string) $request->getLocale(), 'de');
        $fmt = static fn (float $n, int $dec = 0): string => number_format($n, $dec, $de ? ',' : '.', $de ? '.' : ',');

        // Bild
        $src = ''; $w = 0; $h = 0;
        if ($model->rct_measure_image) {
            $file = FilesModel::findByUuid($model->rct_measure_image);
            if ($file !== null && is_file($file->getAbsolutePath())) {
                $src = '/' . $file->path;
                try {
                    $f = new File($file->path);
                    $w = (int) $f->width; $h = (int) $f->height;
                } catch (\Throwable) {
                }
            }
        }

        // Maß + Teilung (0 unten, Maß oben, Hauptstriche in „runden“ Schritten)
        $value = max(0, (int) $model->rct_measure_value);
        $kind  = \in_array($model->rct_measure_kind, self::KINDS, true) ? (string) $model->rct_measure_kind : 'dia';
        $ticks = [];
        if ($value > 0) {
            $step = $this->niceStep($value);
            $minor = $step / 5;
            for ($v = $minor; $v < $value - 0.0001; $v += $minor) {
                $pos = $v / $value;
                $major = abs(fmod($v + 0.0001, $step)) < 0.001;
                $ticks[] = [
                    'pos'   => round($pos * 100, 3),
                    'major' => $major,
                    'label' => ($major && $pos <= 0.88) ? $fmt($v) : '',
                ];
            }
        }

        // Gewicht (kg) → ab 1000 kg in Tonnen
        $weight = '';
        $kg = (float) str_replace(',', '.', (string) $model->rct_measure_weight);
        if ($kg > 0) {
            if ($kg >= 1000) {
                $t = $kg / 1000;
                $weight = $fmt($t, fmod($t, 1.0) < 0.05 ? 0 : 1) . ' t';
            } else {
                $weight = $fmt($kg, fmod($kg, 1.0) == 0.0 ? 0 : 1) . ' kg';
            }
        }

        $template->src        = $src;
        $template->imgW       = $w;
        $template->imgH       = $h;
        $template->alt        = htmlspecialchars((string) $model->rct_measure_alt, ENT_QUOTES, 'UTF-8');
        $template->caption    = $this->formatText((string) $model->rct_measure_caption);
        $template->value      = $value;
        $template->valueText  = $value > 0 ? $fmt($value) : '';
        $template->kind       = $kind;
        $template->ticks      = $ticks;
        $template->side       = $model->rct_measure_side === 'right' ? 'right' : 'left';
        $template->weight     = $weight;
        $template->overline   = htmlspecialchars((string) $model->rct_measure_overline, ENT_QUOTES, 'UTF-8');
        $template->headline   = strip_tags((string) $model->rct_measure_headline, '<em>');
        $template->headline2  = strip_tags((string) $model->rct_measure_headline2, '<em>');
        $template->hlTag      = $model->rct_measure_hl_tag === 'h3' ? 'h3' : 'h2';
        $template->text       = $this->formatText((string) $model->rct_measure_text);

        $cssId              = StringUtil::deserialize($model->cssID, true);
        $template->htmlId   = trim($cssId[0] ?? '', '"\'');
        $template->cssClass = $cssId[1] ?? '';

        $GLOBALS['TL_BODY']['rct-measure-js'] = '<script src="bundles/rct/js/rct-measure.js" defer></script>';

        return $template->getResponse();
    }

    /** Hauptstrich-Abstand: 1 / 2 / 2,5 / 5 × 10^n, so dass ca. 3–6 Hauptstriche entstehen */
    private function niceStep(float $value): float
    {
        $raw = $value / 5;
        $p = 10 ** floor(log10($raw));
        foreach ([1, 2, 2.5, 5, 10] as $m) {
            if ($raw <= $m * $p) {
                return $m * $p;
            }
        }

        return 10 * $p;
    }

    /** wie Hero-Begleittext: Enter = Umbruch, erlaubt <br>, <strong>, <em>, <b>, <i> */
    private function formatText(string $raw): string
    {
        $raw = trim(str_replace(["\r\n", "\r"], "\n", html_entity_decode($raw, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
        if ($raw === '') {
            return '';
        }
        $marks = [];
        $raw = preg_replace_callback('#<(/?)(br|strong|em|b|i)\s*/?>#i', static function (array $m) use (&$marks): string {
            $key = "\x01" . \count($marks) . "\x02";
            $tag = strtolower($m[2]);
            $marks[$key] = $tag === 'br' ? '<br>' : '<' . $m[1] . $tag . '>';

            return $key;
        }, $raw);

        return nl2br(strtr(htmlspecialchars($raw, ENT_QUOTES, 'UTF-8'), $marks), false);
    }
}
