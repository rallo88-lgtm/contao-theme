<?php

namespace Rallo\ContaoTheme\Controller\Backend;

use Contao\CoreBundle\Controller\AbstractBackendController;
use Doctrine\DBAL\Connection;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Annotation\Route;

#[Route('/contao/rct-config', name: 'rct_config', defaults: ['_scope' => 'backend', '_token_check' => true])]
class RctConfigController extends AbstractBackendController
{
    public const ALL_THEMES = [
        'default'           => 'Light Blue',
        'lime'              => 'Lime Tech',
        // ── Soft Edition (NEU) ──
        'soft-sage'         => 'Salbei (soft)',
        'soft-sky'          => 'Himmel (soft)',
        'soft-honey'        => 'Honig (soft)',
        'soft-rose'         => 'Rose (soft)',
        // ── bestehende Themes ──
        'purple'            => 'Deep Purple',
        'dark-cherry-bloom' => 'Baccara Rose',
        'dark-cherry'       => 'Dark Cherry',
        'honey-moon'        => 'Honey Moon',
        'candy-chaos'       => 'Candy Chaos',
        'sparta'            => 'Sparta',
        'sparta2'           => 'Sparta II',
        'toxic-green'       => 'Toxic Green',
        'claudy-sky'        => 'Claudy Sky',
        'glass-tank'        => 'Glass Tank',
        'neon-grid'         => 'Neon Grid',
        'magnetic-field'    => 'Magnetic Field',
        'baker-street'      => 'Baker Street',
        'lotus'             => 'Lotus',
        'plasma'            => 'Plasma',
        'inversion'         => 'Inversion',
        'fire'              => 'Fire',
        'wave'              => 'Wave',
        'starry'            => 'Starry Planes',
        'datenmeer'         => 'Datenmeer',
        'floss-meer'        => 'Floß im Datenmeer',
        'wald'              => 'Wald',
    ];

    private const DEFAULTS = [
        'rct_font_body'          => 'Space Grotesk',
        'rct_font_mono'          => 'DM Mono',
        'rct_color_accent'       => '#27c4f4',
        'rct_color_primary'      => '#2951c7',
        'rct_color_primary_light'=> '#27c4f4',
        'rct_color_body_bg'      => '#000000',
        'rct_grad1'              => '#27c4f4',
        'rct_grad2'              => '#2951c7',
        'rct_grad3'              => '#1d2db2',
        'rct_grad4'              => '#14054a',
        'rct_sidebar_width'      => '260px',
        'rct_header_height'      => '64px',
        'rct_radius'             => '0.125rem',
        'rct_allowed_themes'     => '',
        'rct_canvas_enabled'     => '1',
        'rct_dots_enabled'       => '1',
        'rct_aurora_speed'       => '1.0',
        'rct_klaro_global'       => '0',
    ];

    public const PRESETS = [
        'soft-edition' => [
            'label'  => 'Soft Edition (Coach/Therapie/Beratung)',
            'themes' => ['soft-sage', 'soft-sky', 'soft-honey', 'soft-rose'],
        ],
    ];

    public function __construct(private readonly Connection $db) {}

    public function __invoke(Request $request): Response
    {
        $saved = false;

        if ($request->isMethod('POST')) {
            $this->saveConfig($request);
            $saved = true;
        }

        $config = $this->loadConfig();
        $fonts  = $this->scanFonts($request);

        return $this->render('@Rct/backend/rct_config.html.twig', [
            'headline'   => 'RCT Theme-Einstellungen',
            'config'     => $config,
            'fonts'      => $fonts,
            'saved'      => $saved,
            'defaults'   => self::DEFAULTS,
            'all_themes' => self::ALL_THEMES,
            'presets'    => self::PRESETS,
        ]);
    }

    private function loadConfig(): array
    {
        $row = $this->db->fetchAssociative("SELECT * FROM tl_rct_config LIMIT 1");
        if (!$row) {
            return self::DEFAULTS;
        }
        return array_merge(self::DEFAULTS, array_filter($row, fn($v) => $v !== null && $v !== ''));
    }

    private function saveConfig(Request $request): void
    {
        // Preset-Buttons setzen Allowed-Themes direkt und überspringen den normalen Form-Flow.
        $preset = $request->request->get('rct_apply_preset', '');
        if ($preset !== '' && isset(self::PRESETS[$preset])) {
            $themes = self::PRESETS[$preset]['themes'];
            // Validate: alle Theme-Slugs müssen in ALL_THEMES existieren UND mind. einer da sein.
            // Schützt gegen leere/getypose Preset-Definitionen, die sonst silent „alle erlaubt" setzen würden.
            $valid = array_values(array_intersect($themes, array_keys(self::ALL_THEMES)));
            if (empty($valid) || count($valid) !== count($themes)) {
                return;
            }
            $data = ['tstamp' => time(), 'rct_allowed_themes' => implode(',', $valid)];
            $exists = $this->db->fetchOne("SELECT id FROM tl_rct_config LIMIT 1");
            if ($exists) {
                $this->db->update('tl_rct_config', $data, ['id' => $exists]);
            } else {
                $this->db->insert('tl_rct_config', array_merge(self::DEFAULTS, $data));
            }
            return;
        }

        $fields = array_keys(self::DEFAULTS);
        $data   = ['tstamp' => time()];

        foreach ($fields as $field) {
            if ($field === 'rct_allowed_themes') {
                continue;
            }
            // Checkbox fields
            if (in_array($field, ['rct_canvas_enabled', 'rct_dots_enabled', 'rct_klaro_global'])) {
                $data[$field] = $request->request->has($field) ? '1' : '0';
                continue;
            }
            // Float speed field
            if ($field === 'rct_aurora_speed') {
                $raw = (float)($request->request->get($field) ?? '1.0');
                $data[$field] = number_format(max(0.1, min(5.0, $raw)), 1, '.', '');
                continue;
            }
            $val = $request->request->get($field, '');
            // Validate hex colors
            if (str_starts_with($field, 'rct_color_') || str_starts_with($field, 'rct_grad')) {
                $val = preg_match('/^#[0-9a-fA-F]{6}$/', $val) ? $val : self::DEFAULTS[$field];
            }
            // Validate dimension fields
            if (in_array($field, ['rct_sidebar_width', 'rct_header_height', 'rct_radius'])) {
                $val = preg_match('/^[\d.]+\s*(px|rem|em|%)$/', trim($val)) ? trim($val) : self::DEFAULTS[$field];
            }
            $data[$field] = $val;
        }

        // Validate allowed themes checkboxes — at least one must remain
        $submitted = $request->request->all('rct_allowed_themes') ?? [];
        $valid     = array_values(array_intersect($submitted, array_keys(self::ALL_THEMES)));
        $data['rct_allowed_themes'] = !empty($valid) ? implode(',', $valid) : '';

        $exists = $this->db->fetchOne("SELECT id FROM tl_rct_config LIMIT 1");
        if ($exists) {
            $this->db->update('tl_rct_config', $data, ['id' => $exists]);
        } else {
            $this->db->insert('tl_rct_config', $data);
        }
    }

    private function scanFonts(Request $request): array
    {
        $projectDir = $this->getParameter('kernel.project_dir');
        $bundleDir  = $projectDir . '/public/bundles/rct/fonts';

        // Fallback to bundle source during development
        if (!is_dir($bundleDir)) {
            $bundleDir = \dirname(__DIR__, 3) . '/Resources/public/fonts';
        }

        $families = [];

        foreach ([$bundleDir, $projectDir . '/files/rct-fonts'] as $dir) {
            if (!is_dir($dir)) {
                continue;
            }
            foreach (glob($dir . '/*.{woff2,woff,ttf,otf}', GLOB_BRACE) as $file) {
                $family = $this->extractFamilyName(basename($file));
                if ($family) {
                    $families[$family][] = basename($file);
                }
            }
        }

        ksort($families);
        return $families;
    }

    private function extractFamilyName(string $filename): string
    {
        $name = preg_replace('/\.(woff2?|ttf|otf)$/i', '', $filename);
        // Strip version markers like -v22-, -v16-
        $name = preg_replace('/-v\d+.*$/', '', $name);
        // Strip weight/style suffixes
        $name = preg_replace('/[-_](regular|bold|italic|light|medium|semibold|extrabold|black|\d{3})([-_].*)?$/i', '', $name);
        // Strip locale markers like -latin
        $name = preg_replace('/[-_]latin$/i', '', $name);

        return ucwords(str_replace(['-', '_'], ' ', $name));
    }
}
