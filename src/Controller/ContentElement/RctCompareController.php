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
 * RCT Vorher/Nachher (v1.7.52): zwei Bilder übereinander, ein senkrechter Regler schiebt
 * zwischen „vorher“ (links) und „nachher“ (rechts). Bedienung per Maus/Finger (rct-compare.js)
 * und per Tastatur/Screenreader über ein Range-Feld. Ohne JS: fester Schnitt an der Startposition.
 */
#[AsContentElement(type: 'rct_compare', category: 'rct', template: 'content_element/rct_compare')]
class RctCompareController extends AbstractContentElementController
{
    protected function getResponse(FragmentTemplate $template, ContentModel $model, Request $request): Response
    {
        $before = $this->image($model->rct_compare_before);
        $after  = $this->image($model->rct_compare_after);

        // Seitenverhältnis vom Nachher-Bild (das liegt unten und gibt die Bühne vor)
        $ratioW = $after['w'] ?: $before['w'];
        $ratioH = $after['h'] ?: $before['h'];

        $start = (int) $model->rct_compare_start;
        $start = $start >= 5 && $start <= 95 ? $start : 50;

        $esc = static fn ($v): string => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');

        $template->before      = $before;
        $template->after       = $after;
        $template->beforeAlt   = $esc($model->rct_compare_before_alt);
        $template->afterAlt    = $esc($model->rct_compare_after_alt);
        $template->beforeLabel = $esc($model->rct_compare_before_label);
        $template->afterLabel  = $esc($model->rct_compare_after_label);
        $template->ratioW      = $ratioW;
        $template->ratioH      = $ratioH;
        $template->start       = $start;
        $template->caption     = $this->formatText((string) $model->rct_compare_caption);

        $cssId              = StringUtil::deserialize($model->cssID, true);
        $template->htmlId   = trim($cssId[0] ?? '', '"\'');
        $template->cssClass = $cssId[1] ?? '';

        $GLOBALS['TL_BODY']['rct-compare-js'] = '<script src="bundles/rct/js/rct-compare.js" defer></script>';

        return $template->getResponse();
    }

    /** @return array{src: string, w: int, h: int} */
    private function image($uuid): array
    {
        $out = ['src' => '', 'w' => 0, 'h' => 0];
        if (!$uuid) {
            return $out;
        }
        $file = FilesModel::findByUuid($uuid);
        if ($file === null || !is_file($file->getAbsolutePath())) {
            return $out;
        }
        $out['src'] = '/' . $file->path;
        try {
            $f = new File($file->path);
            $out['w'] = (int) $f->width;
            $out['h'] = (int) $f->height;
        } catch (\Throwable) {
        }

        return $out;
    }

    /** wie beim Maß-Bild: Enter = Umbruch, erlaubt <br>, <strong>, <em>, <b>, <i> */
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
