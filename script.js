/* ============================================================
   中国事件地图 · 新闻纪实风  —  script.js
   重构版：Click 交互 + 悬空透明省份地图 + 本地 JSON CMS 编辑
   ============================================================
   核心功能：
   - 点击省份 → 激活（模糊主图 + 左侧悬空省份地图 + 右侧图文面板）
   - 点击空白区域 / 遮罩层 / 关闭按钮 / Esc 键 → 复原
   - File System API 本地 JSON 编辑 CMS（编辑模式）
   ============================================================ */

;(function () {
  'use strict';

  // ===================== 常量 =====================

  var DATAV_BASE   = 'https://geo.datav.aliyun.com/areas_v3/bound';
  var CHINA_GEO_URL = DATAV_BASE + '/100000_full.json';
  var DATA_JSON_URL = './data.json';

  var NAME_TO_ADCODE = {
    '北京市':'110000','天津市':'120000','河北省':'130000',
    '山西省':'140000','内蒙古自治区':'150000','辽宁省':'210000',
    '吉林省':'220000','黑龙江省':'230000','上海市':'310000',
    '江苏省':'320000','浙江省':'330000','安徽省':'340000',
    '福建省':'350000','江西省':'360000','山东省':'370000',
    '河南省':'410000','湖北省':'420000','湖南省':'430000',
    '广东省':'440000','广西壮族自治区':'450000','海南省':'460000',
    '重庆市':'500000','四川省':'510000','贵州省':'520000',
    '云南省':'530000','西藏自治区':'540000','陕西省':'610000',
    '甘肃省':'620000','青海省':'630000','宁夏回族自治区':'640000',
    '新疆维吾尔自治区':'650000','台湾省':'710000',
    '香港特别行政区':'810000','澳门特别行政区':'820000',
    '北京':'110000','天津':'120000','河北':'130000',
    '山西':'140000','内蒙古':'150000','辽宁':'210000',
    '吉林':'220000','黑龙江':'230000','上海':'310000',
    '江苏':'320000','浙江':'330000','安徽':'340000',
    '福建':'350000','江西':'360000','山东':'370000',
    '河南':'410000','湖北':'420000','湖南':'430000',
    '广东':'440000','广西':'450000','海南':'460000',
    '重庆':'500000','四川':'510000','贵州':'520000',
    '云南':'530000','西藏':'540000','陕西':'610000',
    '甘肃':'620000','青海':'630000','宁夏':'640000',
    '新疆':'650000','台湾':'710000','香港':'810000','澳门':'820000'
  };

  // ===================== DOM =====================

  var $mainMap       = document.getElementById('mainMapContainer');
  var $provinceMap   = document.getElementById('provinceMapContainer');
  var $panelLeft     = document.getElementById('panelLeft');
  var $panelRight    = document.getElementById('panelRight');
  var $panelRightCt  = document.getElementById('panelRightContent');
  var $provinceName  = document.getElementById('provinceName');
  var $mapOverlay    = document.getElementById('mapOverlay');
  var $mapHint       = document.getElementById('mapHint');
  var $mastheadDate  = document.getElementById('mastheadDate');
  var $closeBtn      = document.getElementById('panelCloseBtn');
  var $toast         = document.getElementById('toast');
  var $dataManagerBtn    = document.getElementById('dataManagerBtn');
  var $dataManagerPanel  = document.getElementById('dataManagerPanel');
  var $dataManagerPanelClose = document.getElementById('dataManagerPanelClose');
  var $btnOpenFile   = document.getElementById('btnOpenFile');
  var $btnAuthDirectory = document.getElementById('btnAuthDirectory');
  var $btnSaveFile   = document.getElementById('btnSaveFile');
  var $btnExitEdit   = document.getElementById('btnExitEdit');
  var $jsonFileSelect = document.getElementById('jsonFileSelect');
  var $dataManagerStatus = document.getElementById('dataManagerStatus');
  var $dataManagerInfo   = document.getElementById('dataManagerInfo');
  var $cfgStartDate  = document.getElementById('cfgStartDate');
  var $cfgEndDate    = document.getElementById('cfgEndDate');
  var $cfgYearStep   = document.getElementById('cfgYearStep');
  var $cfgShowTimeLegend = document.getElementById('cfgShowTimeLegend');

  // ===================== 状态 =====================

  var mainChart      = null;
  var provinceChart  = null;
  var eventData      = {};
  var currentAdcode  = null;
  var isActive       = false;
  var geoCache       = {};
  var highlightTimer = null;

  var DEFAULT_TIME_START = '1905-01-01';
  var DEFAULT_TIME_END = '1975-01-01';
  var DEFAULT_TIME_STEP_YEARS = 5;
  var MARKER_TIME_COLORS = ['#FFF5E1', '#FFA500', '#8B0000'];

  var markerTimeConfig = {
    startDate: DEFAULT_TIME_START,
    endDate: DEFAULT_TIME_END,
    stepYears: DEFAULT_TIME_STEP_YEARS
  };
  var isMainTimeLegendVisible = true;
  var currentFileName = 'data.json';
  var directoryHandle = null;
  var fileHandlesMap = {};

  // CMS 编辑相关
  var isEditMode     = false;
  var fileHandle     = null;
  var hasFileSystemAPI = typeof window.showOpenFilePicker !== 'undefined';

  // ===================== 工具函数 =====================

  function setMastheadDate() {
    var d = new Date();
    var w = ['日','一','二','三','四','五','六'];
    $mastheadDate.textContent =
      d.getFullYear() + '年' +
      String(d.getMonth()+1).padStart(2,'0') + '月' +
      String(d.getDate()).padStart(2,'0') + '日 · 星期' + w[d.getDay()];
  }

  async function fetchJSON(url) {
    if (geoCache[url]) return geoCache[url];
    var r = await fetch(url);
    if (!r.ok) throw new Error('Fetch failed (' + r.status + '): ' + url);
    var j = await r.json();
    geoCache[url] = j;
    return j;
  }

  function getAdcode(name) {
    return NAME_TO_ADCODE[name] || null;
  }

  // 通知用户（Toast）
  function showToast(msg, duration) {
    duration = duration || 3000;
    $toast.textContent = msg;
    $toast.classList.add('show');
    setTimeout(function () {
      $toast.classList.remove('show');
    }, duration);
  }

  // HTML / 属性转义（防止引号等字符破坏模板）
  function escapeHtml(s) {
    if (!s) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeCoordinate(value) {
    if (!Array.isArray(value) || value.length < 2) return null;

    var lng = Number(value[0]);
    var lat = Number(value[1]);

    if (!isFinite(lng) || !isFinite(lat)) return null;
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
    return [lng, lat];
  }

  function parseCoordinateInput(raw) {
    if (raw == null) return null;

    var text = String(raw)
      .replace(/，/g, ',')
      .replace(/[；;]/g, ',')
      .replace(/[\[\]【】（）()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!text) return null;

    var parts = [];
    if (text.indexOf(',') >= 0) {
      parts = text.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    } else {
      parts = text.split(' ').map(function (s) { return s.trim(); }).filter(Boolean);
    }

    function normalizeCoordinateSmart(pair) {
      var normal = normalizeCoordinate([pair[0], pair[1]]);
      if (normal) return normal;

      // 常见误填：lat,lng（纬度在前，经度在后）→ 自动纠正为 lng,lat
      var swapped = normalizeCoordinate([pair[1], pair[0]]);
      if (swapped) return swapped;

      return null;
    }

    if (parts.length === 2) {
      return normalizeCoordinateSmart([parts[0], parts[1]]);
    }

    // 兜底：允许类似 "[116.40, 39.90]" / "lng:116.40 lat:39.90" 的输入
    var nums = text.match(/-?\d+(?:\.\d+)?/g);
    if (!nums || nums.length < 2) return null;

    return normalizeCoordinateSmart([nums[0], nums[1]]);
  }

  function formatCoordinateInput(coord) {
    var c = normalizeCoordinate(coord);
    if (!c) return '';
    return c[0].toFixed(2) + ', ' + c[1].toFixed(2);
  }

  function parseDateToTimestamp(dateStr) {
    if (!dateStr) return null;
    var text = String(dateStr).trim();
    var m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;

    var year = Number(m[1]);
    var month = Number(m[2]);
    var day = Number(m[3]);

    var parseMonth = month === 0 ? 1 : month;
    var parseDay = day === 0 ? 1 : day;

    var ts = Date.UTC(year, parseMonth - 1, parseDay, 0, 0, 0, 0);
    var d = new Date(ts);

    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== parseMonth - 1 ||
      d.getUTCDate() !== parseDay
    ) {
      return null;
    }

    return ts;
  }

  function formatFuzzyDate(dateStr) {
    if (!dateStr) return '日期待补充';
    var text = String(dateStr).trim();
    var m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return escapeHtml(text);
    var year = m[1];
    var month = m[2];
    var day = m[3];
    if (month === '00' && day === '00') {
      return year;
    } else if (day === '00') {
      return year + '-' + month;
    }
    return escapeHtml(text);
  }

  function formatTimestampToYMD(ts) {
    var d = new Date(ts);
    return d.getUTCFullYear() + '-' +
      String(d.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(d.getUTCDate()).padStart(2, '0');
  }

  function addYearsAtUTC(ts, years) {
    var d = new Date(ts);
    return Date.UTC(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0);
  }

  function clampStepYears(v) {
    var n = parseInt(v, 10);
    return isFinite(n) && n > 0 ? n : DEFAULT_TIME_STEP_YEARS;
  }

  function normalizeTimeConfig(raw) {
    raw = raw || {};

    var startTs = parseDateToTimestamp(raw.startDate);
    if (startTs == null) startTs = parseDateToTimestamp(DEFAULT_TIME_START);

    var endTs = parseDateToTimestamp(raw.endDate);
    if (endTs == null) endTs = parseDateToTimestamp(DEFAULT_TIME_END);

    if (endTs < startTs) {
      var temp = startTs;
      startTs = endTs;
      endTs = temp;
    }

    var stepYears = clampStepYears(raw.stepYears);

    return {
      startDate: formatTimestampToYMD(startTs),
      endDate: formatTimestampToYMD(endTs),
      startTs: startTs,
      endTs: endTs,
      stepYears: stepYears
    };
  }

  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '').trim();
    if (h.length === 3) {
      h = h.split('').map(function (c) { return c + c; }).join('');
    }
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 0, g: 0, b: 0 };
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  function rgbToHex(r, g, b) {
    function toHex(n) {
      return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    }
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  function interpolateColor(c1, c2, t) {
    var a = hexToRgb(c1);
    var b = hexToRgb(c2);
    return rgbToHex(
      a.r + (b.r - a.r) * t,
      a.g + (b.g - a.g) * t,
      a.b + (b.b - a.b) * t
    );
  }

  function getTimeGradientColor(t) {
    if (t <= 0) return MARKER_TIME_COLORS[0];
    if (t >= 1) return MARKER_TIME_COLORS[2];
    if (t < 0.5) {
      return interpolateColor(MARKER_TIME_COLORS[0], MARKER_TIME_COLORS[1], t / 0.5);
    }
    return interpolateColor(MARKER_TIME_COLORS[1], MARKER_TIME_COLORS[2], (t - 0.5) / 0.5);
  }

  function buildTimePieces(config) {
    var cfg = normalizeTimeConfig(config || markerTimeConfig);
    var startTs = cfg.startTs;
    var endTs = cfg.endTs;
    var stepYears = cfg.stepYears;

    var ranges = [];
    var cursor = startTs;

    while (cursor <= endTs) {
      var next = addYearsAtUTC(cursor, stepYears);
      var rangeEnd = Math.min(endTs, next - 1);

      ranges.push({
        gte: cursor,
        lte: rangeEnd,
        label: formatTimestampToYMD(cursor) + ' ~ ' + formatTimestampToYMD(rangeEnd)
      });

      if (rangeEnd >= endTs) break;
      cursor = next;
    }

    var pieces = [];
    pieces.push({
      lt: startTs,
      label: '早于 ' + cfg.startDate,
      color: MARKER_TIME_COLORS[0]
    });

    ranges.forEach(function (range, idx) {
      var t = ranges.length === 1 ? 0.5 : idx / (ranges.length - 1);
      pieces.push({
        gte: range.gte,
        lte: range.lte,
        label: range.label,
        color: getTimeGradientColor(t)
      });
    });

    pieces.push({
      gt: endTs,
      label: '晚于 ' + cfg.endDate,
      color: MARKER_TIME_COLORS[2]
    });

    return pieces;
  }

  function getMarkerTimeVisualMap(seriesIndex, vmId, position) {
    position = position || {};

    var vm = {
      id: vmId || '',
      type: 'piecewise',
      orient: 'vertical',
      bottom: position.bottom != null ? position.bottom : 20,
      itemWidth: 12,
      itemHeight: 10,
      itemGap: 4,
      textGap: 6,
      seriesIndex: seriesIndex,
      dimension: 2,
      pieces: buildTimePieces(markerTimeConfig),
      outOfRange: {
        color: [MARKER_TIME_COLORS[0], MARKER_TIME_COLORS[2]]
      },
      textStyle: {
        color: '#6b6b60',
        fontFamily: 'Noto Sans SC, sans-serif',
        fontSize: 10
      }
    };

    if (position.left != null) {
      vm.left = position.left;
    } else {
      vm.right = position.right != null ? position.right : 20;
    }

    return vm;
  }

  function getMainTimeVisualMapOption() {
    var vm = getMarkerTimeVisualMap(1, 'main-time-vm', { left: 124, bottom: 24 });
    vm.show = !!isMainTimeLegendVisible;
    return vm;
  }

  function readTimeConfigFromInputs() {
    markerTimeConfig = normalizeTimeConfig({
      startDate: $cfgStartDate ? $cfgStartDate.value : DEFAULT_TIME_START,
      endDate: $cfgEndDate ? $cfgEndDate.value : DEFAULT_TIME_END,
      stepYears: $cfgYearStep ? $cfgYearStep.value : DEFAULT_TIME_STEP_YEARS
    });

    if ($cfgStartDate) $cfgStartDate.value = markerTimeConfig.startDate;
    if ($cfgEndDate) $cfgEndDate.value = markerTimeConfig.endDate;
    if ($cfgYearStep) $cfgYearStep.value = markerTimeConfig.stepYears;
    if ($cfgShowTimeLegend) {
      isMainTimeLegendVisible = !!$cfgShowTimeLegend.checked;
    }
  }

  function refreshTimeVisualMapping() {
    refreshMapData();
    if (isActive && currentAdcode) {
      loadProvinceMap(currentAdcode);
    }
  }

  function normalizeArticle(article) {
    article = article || {};
    return Object.assign({}, article, {
      title: article.title || '',
      date: article.date || '',
      summary: article.summary || '',
      image: article.image || '',
      imageCaption: article.imageCaption || '',
      coordinate: normalizeCoordinate(article.coordinate)
    });
  }

  function normalizeEventsData(events) {
    var source = events || {};
    var normalized = {};

    Object.keys(source).forEach(function (adcode) {
      var p = source[adcode] || {};
      var articles = Array.isArray(p.articles) ? p.articles.map(normalizeArticle) : [];

      normalized[adcode] = Object.assign({}, p, {
        province: p.province || '',
        adcode: p.adcode || adcode,
        articles: articles
      });
    });

    return normalized;
  }

  // ===================== 环境检测 =====================

  function checkFileSystemAPI() {
    if (!hasFileSystemAPI) {
      console.warn('[CMS] File System Access API 不支持，CMS 功能不可用');
      console.log('[CMS] 请在 localhost 环境下使用现代浏览器（Chrome 86+, Edge 86+）');
      return false;
    }
    return true;
  }

  // ===================== 数据加载 =====================

  async function loadEventData() {
    try {
      var j = await fetchJSON(DATA_JSON_URL);
      eventData = normalizeEventsData(j.events);
      currentFileName = 'data.json';
      console.log('[EventMap] ✅ data.json 已加载');
    } catch (e) {
      console.warn('[EventMap] ⚠️ 未找到默认 data.json，展示空状态');
      eventData = {};
      showToast('⚠️ 未找到默认 data.json，展示空状态', 2600);
    }
  }

  // ===================== 热力数据构建 =====================

  /**
   * 遍历 NAME_TO_ADCODE（仅取全称），根据 eventData 中的
   * articles.length 生成 ECharts series 所需的 [{name, value}] 数据。
   */
  function buildMapData() {
    // adcode → 全称（取首次出现的 key，即完整省名）
    var adcodeToName = {};
    Object.keys(NAME_TO_ADCODE).forEach(function (name) {
      var code = NAME_TO_ADCODE[name];
      if (!adcodeToName[code]) adcodeToName[code] = name;
    });

    var data = [];
    var maxCount = 0;

    Object.keys(adcodeToName).forEach(function (code) {
      var name  = adcodeToName[code];
      var count = 0;
      if (eventData[code] && Array.isArray(eventData[code].articles)) {
        count = eventData[code].articles.length;
      }
      data.push({ name: name, value: count });
      if (count > maxCount) maxCount = count;
    });

    return { data: data, maxCount: maxCount };
  }

  /**
   * 提取全国事件散点数据（兼容旧数据：无 coordinate 时自动跳过）
   */
  function buildMainMarkerData() {
    var markers = [];

    Object.keys(eventData || {}).forEach(function (adcode) {
      var provinceData = eventData[adcode] || {};
      var provinceName = provinceData.province || '';
      var articles = Array.isArray(provinceData.articles) ? provinceData.articles : [];

      articles.forEach(function (a, idx) {
        var coord = normalizeCoordinate(a && a.coordinate);
        if (!coord) return;

        var ts = parseDateToTimestamp(a && a.date);
        var markerValue = [coord[0], coord[1], ts == null ? NaN : ts];

        markers.push({
          name: (a && a.title) || (provinceName + ' · 事件 ' + (idx + 1)),
          value: markerValue,
          adcode: adcode,
          articleIndex: idx,
          date: (a && a.date) || '',
          province: provinceName,
          itemStyle: ts == null ? { color: '#9aa0a6' } : undefined
        });
      });
    });

    return markers;
  }

  /**
   * 重新计算热力数据并增量更新主地图 option（不重建实例）
   */
  function refreshMapData() {
    if (!mainChart) return;
    var result = buildMapData();
    var markerData = buildMainMarkerData();
    mainChart.setOption({
      visualMap: [getMainTimeVisualMapOption()],
      series: [
        { id: 'main-heatmap', data: result.data },
        { id: 'main-markers', data: markerData }
      ]
    });
  }

  // ===================== 主地图 =====================

  function getMainMapOption(mapData, maxCount) {
    /*
     * 色阶设计：0 → 30 篇，每 3 篇一个色阶节点（共 11 个）
     * 从宣纸灰白 → 莫兰迪灰绿 → 深墨绿，过渡自然
     */
    var FIXED_MAX = 15;

    var markerData = buildMainMarkerData();

    return {
      backgroundColor: 'transparent',

      geo: {
        map: 'china',
        roam: false,
        aspectScale: 0.78,
        layoutCenter: ['50%', '50%'],
        layoutSize: '92%',
        silent: true,
        zlevel: 0,
        itemStyle: {
          areaColor: 'rgba(0,0,0,0)',
          borderColor: 'rgba(0,0,0,0)'
        },
        emphasis: {
          disabled: true
        },
        select: {
          disabled: true
        }
      },

      /* -------- 热力图例 -------- */
      visualMap: [
        {
          type: 'piecewise',
          min: 0,
          max: FIXED_MAX,
          left: 16,
          bottom: 24,
          itemWidth: 14,
          itemHeight: 10,
          itemGap: 4,
          splitNumber: 10,           
          text: ['15 篇', '0 篇'],
          textStyle: {
            color: '#6b6b60',
            fontFamily: 'Noto Sans SC, sans-serif',
            fontSize: 10
          },
          inRange: {
            color: [
              '#eae6de',   //  0 篇  —— 宣纸米白
              '#dde4d5',   //  3 篇  —— 极淡灰绿
              '#c9d6c3',   //  6 篇  —— 浅灰绿
              '#b3c9a8',   //  9 篇  —— 淡绿
              '#9dba8e',   // 12 篇  —— 灰绿
              '#8fa888',   // 15 篇  —— 中灰绿
              '#7a9a70',   // 18 篇  —— 偏深灰绿
              '#668b5a',   // 21 篇  —— 深灰绿
              '#557a4c',   // 24 篇  —— 墨绿
              '#4a6741',   // 27 篇  —— 深墨绿
              '#3a5533'    // 30 篇  —— 浓墨绿
            ]
          },
          calculable: false,
          seriesIndex: 0
        },
        getMainTimeVisualMapOption()
      ],

      /* -------- 地图系列（独立渲染，不依赖 geo 组件） -------- */
      series: [
        {
          id: 'main-heatmap',
          type: 'map',
          map: 'china',
          roam: false,
          aspectScale: 0.78,
          layoutCenter: ['50%', '50%'],
          layoutSize: '92%',
          selectedMode: false,
          tooltip: { show: false },
          label: {
            show: true,
            fontSize: 10,
            color: '#6b6b60',
            fontFamily: 'Noto Sans SC, sans-serif'
          },
          itemStyle: {
            areaColor: '#eae6de',
            borderColor: '#8a8a7a',
            borderWidth: 0.6
          },
          emphasis: {
            label: { show: true, fontSize: 13, fontWeight: 'bold', color: '#fff' },
            itemStyle: {
              areaColor: '#b08d57',       // 琥珀暖金
              borderColor: '#8a6d3b',
              borderWidth: 1.2
            }
          },
          select: { disabled: true },
          data: mapData.concat([
            { name: '南海诸岛', value: 0, label: { show: false } }
          ])
        },
        {
          id: 'main-markers',
          name: '事件标点',
          type: 'scatter',
          coordinateSystem: 'geo',
          geoIndex: 0,
          zlevel: 6,
          z: 12,
          silent: true,
          symbol: 'pin',
          symbolSize: 24,
          data: markerData,
          tooltip: {
            show: true,
            trigger: 'item',
            backgroundColor: 'rgba(32, 28, 24, 0.92)',
            borderColor: '#b08d57',
            borderWidth: 1,
            padding: [8, 10],
            textStyle: {
              color: '#f5efe3',
              fontSize: 12,
              lineHeight: 18,
              fontFamily: 'Noto Sans SC, sans-serif'
            },
            formatter: function (params) {
              var data = (params && params.data) || {};
              var title = escapeHtml(data.name || '未命名事件');
              var date = formatFuzzyDate(data.date);
              return '<div style="font-weight:700;letter-spacing:.03em;">' + title + '</div>' +
                '<div style="opacity:.85;margin-top:2px;">' + date + '</div>';
            }
          },
          itemStyle: {
            color: '#c84a33',
            borderColor: '#fff4e7',
            borderWidth: 1,
            shadowColor: 'rgba(82, 29, 20, 0.35)',
            shadowBlur: 10
          },
          emphasis: {
            scale: 1.15,
            itemStyle: {
              color: '#d85a43'
            }
          }
        }
      ]
    };
  }

  // 判断点击是否来自地图区域
  function isMapRegionClick(params) {
    if (params.componentType === 'series' && params.seriesType === 'map' && params.name) return true;
    return false;
  }

  async function initMainMap() {
    var geo = await fetchJSON(CHINA_GEO_URL);
    echarts.registerMap('china', geo);

    // 构建热力数据
    var result = buildMapData();

    mainChart = echarts.init($mainMap, null, { renderer: 'canvas' });
    mainChart.setOption(getMainMapOption(result.data, result.maxCount));
    console.log('[EventMap] ✅ 主地图（热力渐变）渲染完成');

    mainChart.on('click', function (params) {
      if (!isMapRegionClick(params)) return;

      var name   = params.name;
      var adcode = getAdcode(name);
      if (!adcode) return;

      if (adcode === currentAdcode) return;

      activateProvince(name, adcode);
    });

    var clickedOnProvince = false;

    mainChart.on('click', function (params) {
      if (isMapRegionClick(params) && getAdcode(params.name)) {
        clickedOnProvince = true;
      }
    });

    mainChart.getZr().on('click', function () {
      setTimeout(function () {
        if (!clickedOnProvince && isActive) {
          deactivate();
        }
        clickedOnProvince = false;
      }, 0);
    });

    window.addEventListener('resize', function () {
      if (mainChart) mainChart.resize();
      if (provinceChart) provinceChart.resize();
    });
  }

  // ===================== 激活 / 复原 =====================

  function activateProvince(name, adcode) {
    currentAdcode = adcode;
    isActive = true;

    // 立即清除点击触发的 emphasis（避免模糊态下残留琥珀金）
    if (mainChart) {
      mainChart.dispatchAction({ type: 'downplay', seriesIndex: 0 });
    }

    $mainMap.classList.add('blurred');
    $mapOverlay.classList.add('active');
    $mapHint.classList.add('hidden');

    $provinceName.textContent = name;
    $panelLeft.classList.add('visible');
    loadProvinceMap(adcode);

    renderRightPanel(name, adcode);
    $panelRight.classList.add('visible');
  }

  function deactivate() {
    if (!isActive) return;

    var chartRef = mainChart;  // 保存引用

    currentAdcode = null;
    isActive = false;

    $mainMap.classList.remove('blurred');
    $mapOverlay.classList.remove('active');
    $mapHint.classList.remove('hidden');

    $panelLeft.classList.remove('visible');
    $panelRight.classList.remove('visible');

    // 刷新热力色（编辑模式下数据可能已变更）
    refreshMapData();

    // 强制清除 series 层级的 emphasis 高亮态，防止琥珀金残留
    if (chartRef) {
      chartRef.dispatchAction({ type: 'downplay', seriesIndex: 0 });
    }
  }

  // ===================== 关闭触发器 =====================

  function setupDismissHandlers() {
    $closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      deactivate();
    });

    $mapOverlay.addEventListener('click', function () {
      deactivate();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isActive) {
        deactivate();
      }
    });
  }

  // ===================== 左侧：省份地图（悬空） =====================

  async function loadProvinceMap(adcode) {
    $provinceMap.innerHTML = '<div class="loading-spinner">正在加载…</div>';

    try {
      var url  = DATAV_BASE + '/' + adcode + '_full.json';
      var geo  = await fetchJSON(url);
      var name = 'province_' + adcode;

      echarts.registerMap(name, geo);

      if (currentAdcode !== adcode) return;

      if (provinceChart) {
        provinceChart.dispose();
        provinceChart = null;
      }

      provinceChart = echarts.init($provinceMap, null, { renderer: 'canvas' });

      var provinceArticles = (eventData[adcode] && Array.isArray(eventData[adcode].articles))
        ? eventData[adcode].articles
        : [];

      var markerData = provinceArticles
        .map(function (a, idx) {
          var c = normalizeCoordinate(a.coordinate);
          if (!c) return null;

          var ts = parseDateToTimestamp(a.date);
          var markerValue = [c[0], c[1], ts == null ? NaN : ts];

          return {
            name: a.title || ('事件 ' + (idx + 1)),
            value: markerValue,
            articleIndex: idx,
            date: a.date || '',
            itemStyle: ts == null ? { color: '#9aa0a6' } : undefined
          };
        })
        .filter(Boolean);

      provinceChart.setOption({
        backgroundColor: 'transparent',
        geo: {
          map: name,
          roam: false,
          aspectScale: 0.85,
          layoutCenter: ['50%', '50%'],
          layoutSize: '85%',
          label: {
            show: true,
            fontSize: 11,
            color: '#3d4a35',
            fontWeight: 500
          },
          itemStyle: {
            areaColor: 'rgba(201, 214, 195, 0.82)',
            borderColor: '#5a6b52',
            borderWidth: 1,
            shadowColor: 'rgba(0, 0, 0, 0.18)',
            shadowBlur: 16,
            shadowOffsetY: 4
          },
          emphasis: {
            label: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
            itemStyle: { areaColor: '#6b7c5e' }
          },
          select: { disabled: true }
        },
        tooltip: {
          trigger: 'item',
          backgroundColor: 'rgba(32, 28, 24, 0.92)',
          borderColor: '#b08d57',
          borderWidth: 1,
          padding: [8, 10],
          textStyle: {
            color: '#f5efe3',
            fontSize: 12,
            lineHeight: 18,
            fontFamily: 'Noto Sans SC, sans-serif'
          },
          formatter: function (params) {
            if (params.seriesType === 'scatter') {
              var d = (params && params.data) || {};
              var title = escapeHtml(d.name || '事件标点');
              var date = escapeHtml(d.date || '日期待补充');
              return '<div style="font-weight:700;letter-spacing:.03em;">' + title + '</div>' +
                '<div style="opacity:.85;margin-top:2px;">' + date + '</div>';
            }
            return '';
          }
        },
        series: [{
          type: 'scatter',
          coordinateSystem: 'geo',
          geoIndex: 0,
          zlevel: 5,
          data: markerData,
          symbol: 'pin',
          symbolSize: 22,
          itemStyle: {
            color: '#c84a33',
            borderColor: '#fff6e8',
            borderWidth: 1.2,
            shadowColor: 'rgba(64, 28, 12, 0.35)',
            shadowBlur: 8
          },
          emphasis: {
            scale: 1.2,
            itemStyle: {
              color: '#d06f45'
            }
          }
        }]
      });

      provinceChart.off('click');
      provinceChart.on('click', function (params) {
        if (!params || params.componentSubType !== 'scatter') return;

        var idx = params.data && typeof params.data.articleIndex === 'number'
          ? params.data.articleIndex
          : -1;
        if (idx < 0) return;

        var targetCard = $panelRightCt.querySelector('.article-card[data-article-idx="' + idx + '"]');
        if (!targetCard) return;

        targetCard.scrollIntoView({ behavior: 'smooth', block: 'start' });

        targetCard.classList.remove('highlight');
        void targetCard.offsetWidth;
        targetCard.classList.add('highlight');

        if (highlightTimer) clearTimeout(highlightTimer);
        highlightTimer = setTimeout(function () {
          targetCard.classList.remove('highlight');
        }, 2000);
      });
    } catch (e) {
      console.error('[EventMap] 省份地图加载失败:', e);
      if (currentAdcode === adcode) {
        $provinceMap.innerHTML =
          '<div class="loading-spinner" style="color:#bbb;">地图数据加载失败</div>';
      }
    }
  }

  // ===================== 右侧：图文面板 =====================

  function renderRightPanel(name, adcode) {
    var data = eventData[adcode];

    // 确保 articles 数组存在
    if (data && !data.articles) data.articles = [];

    // 编辑模式：省份无数据条目时显示初始化按钮
    if (isEditMode && !data) {
      $panelRightCt.innerHTML =
        '<div class="no-data">' +
          '<div class="no-data-icon">➕</div>' +
          '<div class="no-data-text">未初始化数据</div>' +
          '<div class="no-data-sub">' + name + ' 尚无纪实数据，点击下方按钮初始化</div>' +
          '<button class="init-province-btn" data-adcode="' + adcode + '" data-province="' + name + '">' +
            '初始化该省份数据' +
          '</button>' +
        '</div>';

      document.querySelector('.init-province-btn').addEventListener('click', function () {
        var ac = this.getAttribute('data-adcode');
        var pv = this.getAttribute('data-province');
        if (!eventData[ac]) {
          eventData[ac] = {
            province: pv,
            adcode: ac,
            articles: []
          };
        }
        renderRightPanel(pv, ac);
      });

      return;
    }

    // 无数据时的只读缺省状态
    if (!isEditMode && (!data || !data.articles || data.articles.length === 0)) {
      $panelRightCt.innerHTML =
        '<div class="no-data">' +
          '<div class="no-data-icon">📭</div>' +
          '<div class="no-data-text">暂无事件记录</div>' +
          '<div class="no-data-sub">' + name + ' · 当前尚无已收录的纪实报道</div>' +
        '</div>';
      return;
    }

    // 有数据
    var html = '';

    // 只读模式
    if (!isEditMode) {
      html +=
        '<div class="panel-right-header">' +
          '<span class="panel-right-title">' + data.province + ' · 事件纪实</span>' +
          '<span class="panel-right-label">' + data.articles.length + ' 篇</span>' +
        '</div>';

      data.articles.forEach(function (a, idx) {
        var coordText = formatCoordinateInput(a.coordinate);

        html += '<article class="article-card" data-article-idx="' + idx + '">';
        html += '<div class="article-date">' + formatFuzzyDate(a.date) + '</div>';
        html += '<h3 class="article-title">' + escapeHtml(a.title) + '</h3>';
        if (coordText) {
          html += '<div class="article-date">📍 ' + escapeHtml(coordText) + '</div>';
        }
        if (a.image) {
          html += '<div class="article-image-wrapper">';
          html += '<img src="' + escapeHtml(a.image) + '" alt="' + escapeHtml(a.imageCaption) + '" loading="lazy" />';
          if (a.imageCaption) {
            html += '<div class="article-image-caption">' + escapeHtml(a.imageCaption) + '</div>';
          }
          html += '</div>';
        }
        html += '<p class="article-summary">' + escapeHtml(a.summary) + '</p>';
        html += '</article>';
      });
    } else {
      // 编辑模式
      html +=
        '<div class="panel-right-header">' +
          '<span class="panel-right-title">🖊️ ' + data.province + ' · 编辑</span>' +
          '<span class="panel-right-label">' + data.articles.length + ' 篇</span>' +
        '</div>';

      data.articles.forEach(function (a, idx) {
        html += '<article class="article-card edit-mode" data-adcode="' + adcode + '" data-idx="' + idx + '" data-article-idx="' + idx + '">';
        html += '<button class="article-delete-btn" data-adcode="' + adcode + '" data-idx="' + idx + '">🗑️ 删除</button>';

        html += '<div class="article-field-group">';
        html += '<label class="article-field-label">日期</label>';
        html += '<input type="text" class="cms-input cms-date" value="' + escapeHtml(a.date) + '" placeholder="YYYY-MM-DD" />';
        html += '</div>';

        html += '<div class="article-field-group">';
        html += '<label class="article-field-label">标题</label>';
        html += '<input type="text" class="cms-input cms-title" value="' + escapeHtml(a.title) + '" placeholder="事件标题" />';
        html += '</div>';

        html += '<div class="article-field-group">';
        html += '<label class="article-field-label">经纬度 (如: 116.40,39.90)</label>';
        html += '<input type="text" class="cms-input cms-coordinate" value="' + escapeHtml(formatCoordinateInput(a.coordinate)) + '" placeholder="经纬度 (如: 116.40,39.90)" />';
        html += '</div>';

        html += '<div class="article-field-group">';
        html += '<label class="article-field-label">图片 URL</label>';
        html += '<input type="text" class="cms-input cms-image" value="' + escapeHtml(a.image) + '" placeholder="https://..." />';
        html += '</div>';

        html += '<div class="article-field-group">';
        html += '<label class="article-field-label">图片说明</label>';
        html += '<input type="text" class="cms-input cms-caption" value="' + escapeHtml(a.imageCaption) + '" placeholder="图片下方说明文字" />';
        html += '</div>';

        html += '<div class="article-field-group">';
        html += '<label class="article-field-label">正文摘要</label>';
        html += '<textarea class="cms-textarea cms-summary" placeholder="事件正文内容...">' + escapeHtml(a.summary) + '</textarea>';
        html += '</div>';

        html += '</article>';
      });

      html += '<button class="add-article-btn" data-adcode="' + adcode + '">➕ 新增纪实文章</button>';
    }

    $panelRightCt.innerHTML = html;

    // 编辑模式：绑定事件
    if (isEditMode) {
      setupEditModeBindings(adcode);
    }
  }

  // ===================== 编辑模式：表单绑定 =====================

  function setupEditModeBindings(adcode) {
    // 删除文章
    var deleteButtons = $panelRightCt.querySelectorAll('.article-delete-btn');
    deleteButtons.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var idx = parseInt(this.getAttribute('data-idx'), 10);
        eventData[adcode].articles.splice(idx, 1);
        renderRightPanel(eventData[adcode].province, adcode);
      });
    });

    // 新增文章
    var addBtn = $panelRightCt.querySelector('.add-article-btn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        eventData[adcode].articles.push({
          title: '',
          date: '',
          summary: '',
          image: '',
          imageCaption: '',
          coordinate: null
        });
        renderRightPanel(eventData[adcode].province, adcode);
      });
    }

    // 表单输入绑定
    var inputs = $panelRightCt.querySelectorAll('.cms-input, .cms-textarea');
    inputs.forEach(function (input) {
      var card = input.closest('.article-card.edit-mode');
      if (!card) return;

      var idx = parseInt(card.getAttribute('data-idx'), 10);
      var fieldClass = input.className;

      input.addEventListener('input', function () {
        if (fieldClass.includes('cms-date')) {
          eventData[adcode].articles[idx].date = this.value;
        } else if (fieldClass.includes('cms-title')) {
          eventData[adcode].articles[idx].title = this.value;
        } else if (fieldClass.includes('cms-image')) {
          eventData[adcode].articles[idx].image = this.value;
        } else if (fieldClass.includes('cms-caption')) {
          eventData[adcode].articles[idx].imageCaption = this.value;
        } else if (fieldClass.includes('cms-coordinate')) {
          eventData[adcode].articles[idx].coordinate = parseCoordinateInput(this.value);
          if (isActive && currentAdcode === adcode) {
            loadProvinceMap(adcode);
          }
        } else if (fieldClass.includes('cms-summary')) {
          eventData[adcode].articles[idx].summary = this.value;
        }
      });
    });
  }

  // 保存前兜底：把当前右侧编辑表单中的值强制回写到内存数据
  function syncActivePanelDraftToState() {
    if (!isEditMode) return;

    var cards = $panelRightCt.querySelectorAll('.article-card.edit-mode');
    cards.forEach(function (card) {
      var idx = parseInt(card.getAttribute('data-idx'), 10);
      var adcode = card.getAttribute('data-adcode') || currentAdcode;

      if (!isFinite(idx) || !adcode || !eventData[adcode] || !eventData[adcode].articles[idx]) return;

      var article = eventData[adcode].articles[idx];

      var $date = card.querySelector('.cms-date');
      var $title = card.querySelector('.cms-title');
      var $coord = card.querySelector('.cms-coordinate');
      var $image = card.querySelector('.cms-image');
      var $caption = card.querySelector('.cms-caption');
      var $summary = card.querySelector('.cms-summary');

      if ($date) article.date = $date.value;
      if ($title) article.title = $title.value;
      if ($image) article.image = $image.value;
      if ($caption) article.imageCaption = $caption.value;
      if ($summary) article.summary = $summary.value;
      if ($coord) article.coordinate = parseCoordinateInput($coord.value);
    });
  }

  function resetDirectoryModeUI() {
    directoryHandle = null;
    fileHandlesMap = {};
    if ($jsonFileSelect) {
      $jsonFileSelect.innerHTML = '';
      $jsonFileSelect.style.display = 'none';
    }
  }

  function renderJsonFileSelect() {
    if (!$jsonFileSelect) return;

    var names = Object.keys(fileHandlesMap).sort(function (a, b) {
      return a.localeCompare(b, 'zh-CN');
    });

    $jsonFileSelect.innerHTML = '';

    if (names.length === 0) {
      $jsonFileSelect.style.display = 'none';
      return;
    }

    names.forEach(function (name) {
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      $jsonFileSelect.appendChild(option);
    });

    if (!fileHandlesMap[currentFileName]) {
      currentFileName = names[0];
    }

    $jsonFileSelect.value = currentFileName;
    $jsonFileSelect.style.display = 'block';
  }

  async function loadDataFromFileHandle(handle, fileName, silent) {
    if (!handle) throw new Error('无效的文件句柄');

    var file = await handle.getFile();
    var text = await file.text();
    var json = JSON.parse(text);

    eventData = normalizeEventsData(json.events);
    fileHandle = handle;
    currentFileName = fileName || file.name || currentFileName;
    isEditMode = true;

    refreshMapData();

    if (isActive && currentAdcode) {
      loadProvinceMap(currentAdcode);
      renderRightPanel($provinceName.textContent, currentAdcode);
    }

    updateDataManagerUI();

    if (!silent) {
      showToast('✅ 已切换到 ' + currentFileName, 1800);
    }
  }

  async function scanDirectoryJsonFiles() {
    fileHandlesMap = {};

    if (!directoryHandle) return;

    for await (const entry of directoryHandle.values()) {
      if (!entry || entry.kind !== 'file') continue;
      if (!/\.json$/i.test(entry.name || '')) continue;
      fileHandlesMap[entry.name] = entry;
    }
  }

  async function authorizeDirectoryAndScan() {
    if (typeof window.showDirectoryPicker === 'undefined') {
      showToast('⚠️ 当前浏览器不支持目录授权', 2400);
      return;
    }

    try {
      directoryHandle = await window.showDirectoryPicker();
      await scanDirectoryJsonFiles();

      var names = Object.keys(fileHandlesMap);
      if (names.length === 0) {
        showToast('⚠️ 目录中未发现 JSON 文件', 2200);
        renderJsonFileSelect();
        updateDataManagerUI();
        return;
      }

      if (!fileHandlesMap[currentFileName]) {
        currentFileName = names.sort(function (a, b) {
          return a.localeCompare(b, 'zh-CN');
        })[0];
      }

      renderJsonFileSelect();
      await loadDataFromFileHandle(fileHandlesMap[currentFileName], currentFileName, true);

      if ($btnOpenFile) $btnOpenFile.disabled = true;
      showToast('✅ 目录授权成功，可切换数据集', 2200);
    } catch (e) {
      if (e && e.name === 'AbortError') {
        showToast('ℹ️ 已取消目录授权', 1600);
      } else {
        console.error('[CMS] 目录授权失败:', e);
        showToast('❌ 目录授权失败，请重试', 2400);
      }
    }
  }

  async function handleJsonFileSelectChange() {
    if (!$jsonFileSelect) return;
    var nextName = $jsonFileSelect.value;
    if (!nextName || !fileHandlesMap[nextName]) return;

    try {
      currentFileName = nextName;
      await loadDataFromFileHandle(fileHandlesMap[currentFileName], currentFileName, true);
      showToast('✅ 已切换到 ' + currentFileName, 1500);
    } catch (e) {
      console.error('[CMS] 切换文件失败:', e);
      showToast('❌ 文件读取失败：' + currentFileName, 2400);
    }
  }

  // ===================== CMS：文件操作 =====================

  async function openLocalFile() {
    if (!checkFileSystemAPI()) {
      alert('您的浏览器不支持文件系统访问 API。\n请在 localhost 环境下使用 Chrome 86+ 或 Edge 86+');
      return;
    }

    try {
      var files = await window.showOpenFilePicker({
        types: [
          {
            description: 'JSON Files',
            accept: { 'application/json': ['.json'] }
          }
        ],
        suggestedName: 'data.json'
      });

      if (!files || files.length === 0) return;

      resetDirectoryModeUI();
      fileHandle = files[0];
      currentFileName = fileHandle.name || 'data.json';
      await loadDataFromFileHandle(fileHandle, currentFileName, true);

      showToast('✅ 文件已成功打开，进入编辑模式', 2000);
      console.log('[CMS] ✅ 文件打开成功，进入编辑模式');
    } catch (e) {
      if (e.name === 'AbortError') {
        showToast('ℹ️ 已取消文件选择', 1500);
      } else {
        console.error('[CMS] 文件打开失败:', e);
        showToast('❌ 文件打开失败: ' + e.message, 2400);
      }
    }
  }

  async function saveLocalFile() {
    try {
      syncActivePanelDraftToState();

      var json = { events: eventData };
      var jsonStr = JSON.stringify(json, null, 2);

      // 目录授权模式：优先静默保存当前选中文件
      if (directoryHandle && fileHandlesMap[currentFileName]) {
        try {
          var writableByDir = await fileHandlesMap[currentFileName].createWritable();
          await writableByDir.write(jsonStr);
          await writableByDir.close();
          fileHandle = fileHandlesMap[currentFileName];
          showToast('✅ 已保存到 ' + currentFileName, 1800);
          return;
        } catch (dirSaveErr) {
          console.warn('[CMS] 目录模式静默保存失败，尝试另存:', dirSaveErr);
        }
      }

      // 单文件模式：已有句柄优先覆盖
      if (fileHandle) {
        try {
          var writable = await fileHandle.createWritable();
          await writable.write(jsonStr);
          await writable.close();
          showToast('✅ 数据已成功同步至本地 JSON', 2000);
          return;
        } catch (singleSaveErr) {
          console.warn('[CMS] 单文件覆盖保存失败，尝试另存:', singleSaveErr);
        }
      }

      // 回退：使用保存对话框，并带 suggestedName
      if (typeof window.showSaveFilePicker === 'undefined') {
        throw new Error('当前浏览器不支持保存文件选择器');
      }

      var saveHandle = await window.showSaveFilePicker({
        suggestedName: currentFileName || 'data.json',
        types: [
          {
            description: 'JSON Files',
            accept: { 'application/json': ['.json'] }
          }
        ]
      });

      var writableByPicker = await saveHandle.createWritable();
      await writableByPicker.write(jsonStr);
      await writableByPicker.close();

      fileHandle = saveHandle;
      currentFileName = saveHandle.name || currentFileName;
      if ($jsonFileSelect && fileHandlesMap[currentFileName]) {
        $jsonFileSelect.value = currentFileName;
      }
      updateDataManagerUI();
      showToast('✅ 已完成保存', 1800);
    } catch (e) {
      if (e && e.name === 'AbortError') {
        showToast('ℹ️ 已取消保存', 1500);
      } else {
        console.error('[CMS] 文件保存失败:', e);
        showToast('❌ 文件保存失败: ' + e.message, 2400);
      }
    }
  }

  async function exitEditMode() {
    isEditMode = false;
    fileHandle = null;
    currentFileName = 'data.json';
    resetDirectoryModeUI();

    // 清除 data.json 缓存并重新加载原始数据
    delete geoCache[DATA_JSON_URL];
    await loadEventData();

    updateDataManagerUI();

    // 刷新热力地图
    refreshMapData();

    // 如果当前面板展开，重新渲染为只读模式
    if (isActive && currentAdcode && eventData[currentAdcode]) {
      renderRightPanel(eventData[currentAdcode].province, currentAdcode);
    } else if (isActive) {
      deactivate();
    }

    showToast('✅ 已退出编辑模式，数据已恢复', 1500);
    console.log('[CMS] ✅ 已退出编辑模式');
  }

  function updateDataManagerUI() {
    var statusText = isEditMode ? '当前模式：✏️ 编辑中' : '当前模式：只读预览';
    $dataManagerStatus.textContent = statusText;

    var isDirectoryMode = !!directoryHandle;

    $btnOpenFile.style.display = isEditMode ? 'none' : 'block';
    $btnSaveFile.style.display = isEditMode ? 'block' : 'none';
    $btnExitEdit.style.display = isEditMode ? 'block' : 'none';

    if ($btnOpenFile) {
      $btnOpenFile.disabled = isDirectoryMode;
    }

    if ($jsonFileSelect) {
      $jsonFileSelect.style.display = isDirectoryMode ? 'block' : 'none';
      if (isDirectoryMode && fileHandlesMap[currentFileName]) {
        $jsonFileSelect.value = currentFileName;
      }
    }

    var fileInfo = isEditMode
      ? (isDirectoryMode
        ? '📁 目录模式<br>📄 当前文件: ' + escapeHtml(currentFileName) + '<br>可切换文件数: ' + Object.keys(fileHandlesMap).length + '<br>已加载 ' + Object.keys(eventData).length + ' 个省份的数据'
        : '📄 单文件模式<br>📄 当前文件: ' + escapeHtml(currentFileName) + '<br>已加载 ' + Object.keys(eventData).length + ' 个省份的数据')
      : '📄 未打开文件<br>当前预览: ' + escapeHtml(currentFileName);
    $dataManagerInfo.innerHTML = fileInfo;
  }

  // ===================== 数据管理面板控制 =====================

  function setupDataManagerUI() {
    $dataManagerBtn.addEventListener('click', function () {
      $dataManagerPanel.classList.toggle('visible');
    });

    $dataManagerPanelClose.addEventListener('click', function () {
      $dataManagerPanel.classList.remove('visible');
    });

    if ($btnAuthDirectory) {
      $btnAuthDirectory.addEventListener('click', authorizeDirectoryAndScan);
    }
    $btnOpenFile.addEventListener('click', openLocalFile);
    $btnSaveFile.addEventListener('click', saveLocalFile);
    $btnExitEdit.addEventListener('click', exitEditMode);

    if ($jsonFileSelect) {
      $jsonFileSelect.addEventListener('change', handleJsonFileSelectChange);
    }

    readTimeConfigFromInputs();

    if ($cfgShowTimeLegend) {
      $cfgShowTimeLegend.checked = isMainTimeLegendVisible;
    }

    [$cfgStartDate, $cfgEndDate, $cfgYearStep, $cfgShowTimeLegend].forEach(function (el) {
      if (!el) return;
      el.addEventListener('change', function () {
        readTimeConfigFromInputs();
        refreshTimeVisualMapping();
      });
      el.addEventListener('input', function () {
        readTimeConfigFromInputs();
        refreshTimeVisualMapping();
      });
    });

    updateDataManagerUI();
  }

  // ===================== 启动 =====================

  async function bootstrap() {
    try {
      setMastheadDate();
      await loadEventData();
      await initMainMap();
      setupDismissHandlers();
      setupDataManagerUI();

      if (!hasFileSystemAPI) {
        console.warn('[EventMap] File System Access API 不可用，CMS 功能已禁用');
      }

      console.log('[EventMap] ✅ 应用启动完成（Click 交互模式 + CMS）');
    } catch (e) {
      console.error('[EventMap] ❌ 启动失败:', e);
      if ($mainMap) {
        $mainMap.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:center;height:100%;' +
          'color:#999;font-size:14px;text-align:center;padding:40px;line-height:2;">' +
          '地图加载失败<br>请确保网络连接正常后刷新页面</div>';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
