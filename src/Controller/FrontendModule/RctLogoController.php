<?php

namespace Rallo\ContaoTheme\Controller\FrontendModule;

use Contao\CoreBundle\Controller\FrontendModule\AbstractFrontendModuleController;
use Contao\CoreBundle\DependencyInjection\Attribute\AsFrontendModule;
use Contao\CoreBundle\Twig\FragmentTemplate;
use Contao\FilesModel;
use Contao\ModuleModel;
use Contao\PageModel;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

#[AsFrontendModule(type: 'rct_logo', category: 'rct', template: 'frontend_module/rct_logo')]
class RctLogoController extends AbstractFrontendModuleController
{
    protected function getResponse(FragmentTemplate $template, ModuleModel $model, Request $request): Response
    {
        $template->logoUrl         = $this->logoUrl((string) $model->rct_logo_url, $request);
        $template->altText         = $model->rct_logo_alt ?: (string) $model->name;
        $template->hideMobile      = (bool) $model->rct_logo_hide_mobile;
        $template->logoStyle       = $model->rct_logo_style ?: 'sidebar';
        $template->logoImage       = null;
        $template->logoImageMobile = null;
        $template->rct_visibility  = (string) $model->rct_visibility;

        $template->logoSize       = null;
        $template->logoSizeMobile = null;

        if ($model->rct_logo_image) {
            $file = FilesModel::findByUuid($model->rct_logo_image);
            if ($file !== null) {
                $template->logoImage = $file->path;
                $template->logoSize  = $this->imageSize($file->path);
            }
        }

        if ($model->rct_logo_image_mobile) {
            $file = FilesModel::findByUuid($model->rct_logo_image_mobile);
            if ($file !== null) {
                $template->logoImageMobile = $file->path;
                $template->logoSizeMobile  = $this->imageSize($file->path);
            }
        }

        return $template->getResponse();
    }

    /**
     * Echte Bildmaße für width/height am <img> (v1.7.45, PageSpeed): Der Browser reserviert den Platz, bevor das Logo geladen ist –
     * sonst springt der Header beim Laden (Layout Shift). Am fertigen Bild ändert sich nichts, die Maße sind die natürlichen.
     * SVG nur mit festen width/height-Attributen (ohne die rechnet jeder Browser anders); Rasterbilder über getimagesize().
     *
     * @return array{0:int,1:int}|null
     */
    private function imageSize(string $path): ?array
    {
        $abs = \Contao\System::getContainer()->getParameter('kernel.project_dir') . '/' . ltrim($path, '/');
        if (!is_file($abs)) {
            return null;
        }
        if (strtolower(pathinfo($abs, PATHINFO_EXTENSION)) === 'svg') {
            $head = (string) file_get_contents($abs, false, null, 0, 4096);
            if (preg_match('/<svg\b[^>]*>/is', $head, $tag)
                && preg_match('/\swidth="([\d.]+)(?:px)?"/i', $tag[0], $w)
                && preg_match('/\sheight="([\d.]+)(?:px)?"/i', $tag[0], $h)) {
                return [(int) round((float) $w[1]), (int) round((float) $h[1])];
            }
            return null;
        }
        $size = @getimagesize($abs);
        return $size ? [(int) $size[0], (int) $size[1]] : null;
    }

    /**
     * Leer oder „/“ = Startseite der aktuellen Sprache (Ralph 19.11.2026): auf /en/… führt das Logo nach /en/,
     * nicht zur deutschen Startseite. Eine andere eingetragene URL bleibt wie sie ist.
     */
    private function logoUrl(string $url, Request $request): string
    {
        $url = trim($url);
        if ($url !== '' && $url !== '/') {
            return $url;
        }
        $page = $request->attributes->get('pageModel');
        $page = $page instanceof PageModel ? $page : ($GLOBALS['objPage'] ?? null);
        if ($page instanceof PageModel) {
            $page->loadDetails();
            $prefix = trim((string) $page->urlPrefix, '/');
            if ($prefix !== '') {
                return '/' . $prefix . '/';
            }
        }

        return '/';
    }
}
