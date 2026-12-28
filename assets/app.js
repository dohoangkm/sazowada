(() => {
    "use strict";

    const MAX_FILE_BYTES = 10 * 1024 * 1024;
    const MAX_IMAGE_PIXELS = 36_000_000;
    const MAX_CANVAS_DIM = 960;
    const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
    const ALLOWED_CALC_METHODS = new Set(["de2000", "oklab", "harmony_contrast", "harmony_earth"]);
    const ALLOWED_RAMP_MODES = new Set(["oklch_hue_arc", "oklab_linear"]);
    const ALLOWED_GAMUT_MODES = new Set(["css4_cusp", "showa_cusp", "chroma_only"]);
    const ALLOWED_HUE_DIRS = new Set(["shortest", "cw", "ccw"]);
    const ALLOWED_GRADE_MODES = new Set(["ramp_lut", "palette_quant", "washi_tint"]);
    const ALLOWED_STEPS = new Set([5, 7, 9, 12]);

    const WADA_DATA = Object.freeze([
        { id: 12, num: "No. 012", nameVI: "Hồng Hermosa & Hồng Cổ Điển", colors: ["#F0B2C9", "#D68C9E"], tags: ["thanh lịch"] },
        { id: 18, num: "No. 018", nameVI: "Xanh Chàm & Vàng Thổ Hoàng", colors: ["#2B3A67", "#D9A441"], tags: ["đất", "tương phản"] },
        { id: 28, num: "No. 028", nameVI: "Cam Mơ & Xanh Lam Nhạt", colors: ["#E29A73", "#A2BAC5"], tags: ["shōwa", "thanh lịch"] },
        { id: 45, num: "No. 045", nameVI: "Vàng Mù Tạt & Tím Nâu Mận", colors: ["#C29C35", "#3C2836"], tags: ["đất", "truyền thống"] },
        { id: 52, num: "No. 052", nameVI: "Xanh Xô Thơm & Đất Nung", colors: ["#7D9078", "#B55B41"], tags: ["đất", "shōwa"] },
        { id: 81, num: "No. 081", nameVI: "Đỏ Chu Sa & Ngà Voi", colors: ["#D4412F", "#F0E8D6"], tags: ["kinh điển", "tương phản"] },
        { id: 153, num: "No. 153", nameVI: "Thanh Từ • Mơ Nhạt • Tím Cà", colors: ["#83A28F", "#E6B289", "#4A293B"], tags: ["truyền thống", "thanh lịch"] },
        { id: 177, num: "No. 177", nameVI: "Đất Nung • Vàng Rơm • Xanh Phiến", colors: ["#B8533B", "#D9C487", "#4A685B"], tags: ["đất", "truyền thống"] },
        { id: 241, num: "No. 241", nameVI: "Cam Đỏ • Chanh Nhạt • Isabella", colors: ["#D94E34", "#EDE29E", "#A89874"], tags: ["kinh điển", "shōwa"] },
        { id: 272, num: "No. 272", nameVI: "Chanh Nhạt • Cam • Ngọc • Salvia", colors: ["#EDE29E", "#E87328", "#3DA894", "#3A6E94"], tags: ["tương phản", "shōwa"] },
        { id: 285, num: "No. 285", nameVI: "Cobalt • Vàng Kim • Hồng Phớt • Mực Đen", colors: ["#2B4B82", "#D4A633", "#DB9E9E", "#1E222A"], tags: ["shōwa", "tương phản"] },
        { id: 348, num: "No. 348", nameVI: "Tím Mận • Hổ Phách • Xanh Dịu • Giấy Da", colors: ["#4A1F31", "#D67B28", "#6E92AA", "#EFE5D2"], tags: ["đất", "kinh điển"] }
    ]);

    const POLICY_COPY = Object.freeze({
        privacy: {
            title: "Chính sách bảo mật",
            paragraphs: [
                "Wada Studio không thu thập, không lưu trữ và không truyền tệp ảnh của bạn về bất kỳ máy chủ nào. Toàn bộ quá trình đọc tệp, trích xuất màu K-Means++ và xuất ảnh PNG diễn ra hoàn toàn trong bộ nhớ trình duyệt cục bộ.",
                "Ứng dụng không sử dụng cookie theo dõi, không lưu token nhạy cảm trong localStorage hay sessionStorage."
            ]
        },
        terms: {
            title: "Điều khoản sử dụng",
            paragraphs: [
                "Bạn giữ toàn quyền sở hữu đối với hình ảnh tải lên và kết quả màu sắc đã xử lý. Không sử dụng công cụ cho nội dung vi phạm pháp luật hoặc vượt quá giới hạn tài nguyên hệ thống.",
                "Bộ dữ liệu màu tham khảo cảm hứng từ bảng màu Sanzo Wada (Haishoku Sokan). Vui lòng hiệu chỉnh màu sắc trên thiết bị đầu ra chuyên dụng trước khi in ấn thương mại."
            ]
        },
        security: {
            title: "Chính sách kiểm soát tệp tải lên",
            paragraphs: [
                "Hệ thống chỉ chấp nhận tệp PNG, JPEG, WebP và GIF có kích thước tối đa 10 MB và độ phân giải không vượt quá 36 MP.",
                "Trước khi giải mã, tệp được kiểm tra cả MIME type lẫn chữ ký byte đầu (magic bytes). Tệp SVG và định dạng có khả năng nhúng script bị từ chối nhằm phòng ngừa XSS."
            ]
        }
    });

    let selectedPalette = WADA_DATA[4];
    let currentRamp = [];
    let currentTagFilter = "all";
    let currentSearchQuery = "";
    let currentRankedList = WADA_DATA.map((pal) => ({ pal, score: null }));
    let sourceImage = null;
    let gradedImageData = null;
    let toastTimer = null;

    const el = {
        errorBanner: document.getElementById("errorBanner"),
        errorBannerTitle: document.getElementById("errorBannerTitle"),
        errorBannerMsg: document.getElementById("errorBannerMsg"),
        errorBannerRef: document.getElementById("errorBannerRef"),
        dismissErrorBtn: document.getElementById("dismissErrorBtn"),
        menuToggleBtn: document.getElementById("menuToggleBtn"),
        mobileNav: document.getElementById("mobileNav"),
        globalSearch: document.getElementById("globalSearch"),
        mobileSearch: document.getElementById("mobileSearch"),
        baseColorPicker: document.getElementById("baseColorPicker"),
        baseColorHex: document.getElementById("baseColorHex"),
        calcMethod: document.getElementById("calcMethod"),
        btnCalculate: document.getElementById("btnCalculate"),
        btnResetView: document.getElementById("btnResetView"),
        rampSteps: document.getElementById("rampSteps"),
        gamutMode: document.getElementById("gamutMode"),
        rampMode: document.getElementById("rampMode"),
        hueDirection: document.getElementById("hueDirection"),
        cuspReadout: document.getElementById("cuspReadout"),
        clippedReadout: document.getElementById("clippedReadout"),
        dropzone: document.getElementById("dropzone"),
        imageInput: document.getElementById("imageInput"),
        fileMeta: document.getElementById("fileMeta"),
        extractedColors: document.getElementById("extractedColors"),
        previewPaletteName: document.getElementById("previewPaletteName"),
        prevPoster: document.getElementById("prevPoster"),
        prevPosterTag: document.getElementById("prevPosterTag"),
        prevPosterNo: document.getElementById("prevPosterNo"),
        prevPosterContrast: document.getElementById("prevPosterContrast"),
        prevUITag: document.getElementById("prevUITag"),
        prevUIButton: document.getElementById("prevUIButton"),
        prevContrastBadge: document.getElementById("prevContrastBadge"),
        prevSwatchList: document.getElementById("prevSwatchList"),
        rampBar: document.getElementById("rampBar"),
        rampMeta: document.getElementById("rampMeta"),
        btnCopyRamp: document.getElementById("btnCopyRamp"),
        gradeMode: document.getElementById("gradeMode"),
        gradeStrength: document.getElementById("gradeStrength"),
        strengthVal: document.getElementById("strengthVal"),
        splitSlider: document.getElementById("splitSlider"),
        splitVal: document.getElementById("splitVal"),
        btnApplyGrade: document.getElementById("btnApplyGrade"),
        btnDownloadImg: document.getElementById("btnDownloadImg"),
        gradeEmptyHint: document.getElementById("gradeEmptyHint"),
        gradeCanvas: document.getElementById("gradeCanvas"),
        resultsTitle: document.getElementById("resultsTitle"),
        resultsCount: document.getElementById("resultsCount"),
        tagFilterBar: document.getElementById("tagFilterBar"),
        palettesGrid: document.getElementById("palettesGrid"),
        policyDialog: document.getElementById("policyDialog"),
        policyModalTitle: document.getElementById("policyModalTitle"),
        policyModalBody: document.getElementById("policyModalBody"),
        closePolicyBtn: document.getElementById("closePolicyBtn"),
        confirmPolicyBtn: document.getElementById("confirmPolicyBtn"),
        toast: document.getElementById("toast"),
        toastMsg: document.getElementById("toastMsg")
    };

    function makeRefId(prefix) {
        return `ERR-${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    function showError(prefix, message) {
        el.errorBannerTitle.textContent = "Không thể hoàn tất thao tác";
        el.errorBannerMsg.textContent = message;
        el.errorBannerRef.textContent = makeRefId(prefix);
        el.errorBanner.classList.add("is-visible");
    }

    function clearError() {
        el.errorBanner.classList.remove("is-visible");
    }

    function showToast(msg) {
        el.toastMsg.textContent = msg;
        el.toast.classList.add("is-visible");
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.toast.classList.remove("is-visible"), 2200);
    }

    async function copyText(value) {
        const safeValue = String(value);
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(safeValue);
            } else {
                const tmp = document.createElement("textarea");
                tmp.value = safeValue;
                tmp.setAttribute("readonly", "true");
                tmp.className = "sr-only";
                document.body.appendChild(tmp);
                tmp.select();
                document.execCommand("copy");
                tmp.remove();
            }
            showToast(`Đã sao chép: ${safeValue}`);
        } catch {
            showError("CLIP", "Trình duyệt từ chối quyền sao chép tự động.");
        }
    }

    window.addEventListener("error", () => {
        showError("APP", "Đã xảy ra sự cố hiển thị không mong muốn.");
    });
    window.addEventListener("unhandledrejection", () => {
        showError("ASYNC", "Tác vụ cục bộ bị gián đoạn.");
    });

    function isValidHex6(value) {
        return /^[0-9a-fA-F]{6}$/.test(String(value).trim());
    }

    function sanitizeHexColor(hex) {
        const clean = String(hex).trim().replace(/^#/, "").toUpperCase();
        return /^[0-9A-F]{6}$/.test(clean) ? `#${clean}` : "#000000";
    }

    function sanitizeFilenameSlug(text) {
        return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "palette";
    }

    function detectMagicBytes(bytes) {
        if (bytes.length < 12) return null;
        if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47 && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A) return "image/png";
        if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return "image/jpeg";
        if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
        if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
        return null;
    }

    function hexToRgb(hex) {
        const n = parseInt(sanitizeHexColor(hex).slice(1), 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    function srgbToLinear(c) {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }

    function linearToSrgbFloat(c) {
        const clamped = Math.max(0, c);
        return (clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055) * 255;
    }

    function linearToSrgbRaw(c) {
        return c < 0 ? -linearToSrgbFloat(-c) : linearToSrgbFloat(c);
    }

    function rgbToOklab({ r, g, b }) {
        const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
        const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
        const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
        const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
        const l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
        return {
            L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
            a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
            b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
        };
    }

    function oklabToRgbFloat({ L, a, b }) {
        const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
        const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
        const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
        const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
        return {
            r: linearToSrgbRaw(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
            g: linearToSrgbRaw(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
            b: linearToSrgbRaw(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
        };
    }

    function oklabToOklch({ L, a, b }) {
        const C = Math.hypot(a, b);
        const h = C < 1e-4 ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
        return { L, C, h };
    }

    function oklchToOklab({ L, C, h }) {
        const rad = h * Math.PI / 180;
        return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
    }

    function inSrgb(rgb, eps = 0.05) {
        return rgb.r >= -eps && rgb.r <= 255 + eps && rgb.g >= -eps && rgb.g <= 255 + eps && rgb.b >= -eps && rgb.b <= 255 + eps;
    }

    function toByteRgb(rgb) {
        return {
            r: Math.max(0, Math.min(255, Math.round(rgb.r))),
            g: Math.max(0, Math.min(255, Math.round(rgb.g))),
            b: Math.max(0, Math.min(255, Math.round(rgb.b)))
        };
    }

    function rgbToHex({ r, g, b }) {
        return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
    }

    function relativeLuminance(rgb) {
        return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
    }

    function wcagContrast(hexA, hexB) {
        const l1 = relativeLuminance(hexToRgb(hexA));
        const l2 = relativeLuminance(hexToRgb(hexB));
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function bestTextColorForBg(hex) {
        return wcagContrast(hex, "#191714") >= wcagContrast(hex, "#FFFFFF") ? "#191714" : "#FFFFFF";
    }

    function rgbToLab({ r, g, b }) {
        const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
        const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
        const y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.0721750;
        const z = (lr * 0.0193339 + lg * 0.1191920 + lb * 0.9503041) / 1.08883;
        const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
        return { L: 116 * f(y) - 16, a: 500 * (f(x) - f(y)), b: 200 * (f(y) - f(z)) };
    }

    function deltaE2000(lab1, lab2) {
        const deg2rad = Math.PI / 180;
        const rad2deg = 180 / Math.PI;
        const k25_7 = 6103515625;

        const C1 = Math.hypot(lab1.a, lab1.b);
        const C2 = Math.hypot(lab2.a, lab2.b);
        const Cbar = 0.5 * (C1 + C2);
        const Cbar7 = Math.pow(Cbar, 7);
        const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + k25_7)));

        const a1p = (1 + G) * lab1.a;
        const a2p = (1 + G) * lab2.a;
        const C1p = Math.hypot(a1p, lab1.b);
        const C2p = Math.hypot(a2p, lab2.b);

        const hAngle = (b, ap) => (b === 0 && ap === 0 ? 0 : (Math.atan2(b, ap) * rad2deg + 360) % 360);
        const h1p = hAngle(lab1.b, a1p);
        const h2p = hAngle(lab2.b, a2p);

        const dLp = lab2.L - lab1.L;
        const dCp = C2p - C1p;
        let dhp = 0;
        if (C1p * C2p !== 0) {
            const diff = h2p - h1p;
            dhp = Math.abs(diff) <= 180 ? diff : (diff > 180 ? diff - 360 : diff + 360);
        }
        const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(0.5 * dhp * deg2rad);

        const Lbarp = 0.5 * (lab1.L + lab2.L);
        const Cbarp = 0.5 * (C1p + C2p);
        let hbarp = h1p + h2p;
        if (C1p * C2p !== 0) {
            if (Math.abs(h1p - h2p) <= 180) hbarp = 0.5 * (h1p + h2p);
            else hbarp = (h1p + h2p < 360 ? h1p + h2p + 360 : h1p + h2p - 360) * 0.5;
        }

        const T = 1
            - 0.17 * Math.cos((hbarp - 30) * deg2rad)
            + 0.24 * Math.cos(2 * hbarp * deg2rad)
            + 0.32 * Math.cos((3 * hbarp + 6) * deg2rad)
            - 0.20 * Math.cos((4 * hbarp - 63) * deg2rad);

        const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
        const Cbarp7 = Math.pow(Cbarp, 7);
        const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + k25_7));
        const l50 = Math.pow(Lbarp - 50, 2);
        const SL = 1 + (0.015 * l50) / Math.sqrt(20 + l50);
        const SC = 1 + 0.045 * Cbarp;
        const SH = 1 + 0.015 * Cbarp * T;
        const RT = -Math.sin(2 * dTheta * deg2rad) * RC;

        const tL = dLp / SL, tC = dCp / SC, tH = dHp / SH;
        return Math.sqrt(Math.max(0, tL * tL + tC * tC + tH * tH + RT * tC * tH));
    }

    const cuspCache = new Map();
    function findOklchCusp(h) {
        const key = Math.round(((h % 360) + 360) % 360) % 360;
        if (cuspCache.has(key)) return cuspCache.get(key);
        let best = { L: 0.65, C: 0 };
        for (let i = 0; i <= 40; i++) {
            const L = i / 40;
            let lo = 0, hi = 0.45;
            for (let k = 0; k < 14; k++) {
                const mid = (lo + hi) * 0.5;
                if (inSrgb(oklabToRgbFloat(oklchToOklab({ L, C: mid, h: key })))) lo = mid;
                else hi = mid;
            }
            if (lo > best.C) best = { L, C: lo };
        }
        cuspCache.set(key, best);
        return best;
    }

    function mapOklchCssColor4(L, C, h, mode) {
        const Lc = Math.max(0, Math.min(1, L));
        let targetC = Math.max(0, C);
        if (mode === "showa_cusp") targetC = Math.min(targetC, 0.145);

        const cusp = findOklchCusp(h);
        const fullRgb = oklabToRgbFloat(oklchToOklab({ L: Lc, C: targetC, h }));
        if (inSrgb(fullRgb)) return { rgb: toByteRgb(fullRgb), clipped: false, cusp };

        if (mode === "chroma_only") {
            let lo = 0, hi = targetC;
            for (let i = 0; i < 18; i++) {
                const mid = (lo + hi) * 0.5;
                if (inSrgb(oklabToRgbFloat(oklchToOklab({ L: Lc, C: mid, h })))) lo = mid;
                else hi = mid;
            }
            return { rgb: toByteRgb(oklabToRgbFloat(oklchToOklab({ L: Lc, C: lo, h }))), clipped: true, cusp };
        }

        const jnd = 0.02;
        let adaptedL = Lc, lo = 0;
        for (let step = 0; step < 12; step++) {
            const t = step / 11;
            const candL = Lc + (cusp.L - Lc) * t * 0.55;
            let cLo = 0, cHi = targetC;
            for (let i = 0; i < 14; i++) {
                const mid = (cLo + cHi) * 0.5;
                if (inSrgb(oklabToRgbFloat(oklchToOklab({ L: candL, C: mid, h })))) cLo = mid;
                else cHi = mid;
            }
            if (cLo > lo && Math.hypot(candL - Lc, cLo - targetC) <= jnd * 4) {
                lo = cLo;
                adaptedL = candL;
            }
        }
        let hi = Math.max(lo, Math.min(targetC, cusp.C));
        for (let i = 0; i < 14; i++) {
            const mid = (lo + hi) * 0.5;
            if (inSrgb(oklabToRgbFloat(oklchToOklab({ L: adaptedL, C: mid, h })))) lo = mid;
            else hi = mid;
        }
        return { rgb: toByteRgb(oklabToRgbFloat(oklchToOklab({ L: adaptedL, C: lo, h }))), clipped: true, cusp };
    }

    function interpolateHue(h0, h1, t, dir) {
        let delta = ((h1 - h0) % 360 + 360) % 360;
        if (dir === "shortest" && delta > 180) delta -= 360;
        if (dir === "ccw") delta = delta === 0 ? 0 : delta - 360;
        return (h0 + delta * t + 360) % 360;
    }

    function generateRamp(colors, steps, rampMode, gamutMode, hueDir) {
        const labs = colors.map((c) => rgbToOklab(hexToRgb(c)));
        const lchs = labs.map(oklabToOklch);
        const out = [];
        let lastCusp = { L: 0.65, C: 0 };

        if (colors.length === 1) {
            const base = lchs[0];
            for (let i = 0; i < steps; i++) {
                const L = 0.2 + (i / Math.max(1, steps - 1)) * 0.72;
                const mapped = mapOklchCssColor4(L, base.C, base.h, gamutMode);
                lastCusp = mapped.cusp;
                out.push({ hex: rgbToHex(mapped.rgb), rgb: mapped.rgb, clipped: mapped.clipped });
            }
            return { ramp: out, cusp: lastCusp };
        }

        for (let i = 0; i < steps; i++) {
            const t = steps === 1 ? 0 : i / (steps - 1);
            const scaled = t * (colors.length - 1);
            const idx = Math.min(colors.length - 2, Math.floor(scaled));
            const localT = scaled - idx;
            let L, C, h;

            if (rampMode === "oklab_linear") {
                ({ L, C, h } = oklabToOklch({
                    L: labs[idx].L + (labs[idx + 1].L - labs[idx].L) * localT,
                    a: labs[idx].a + (labs[idx + 1].a - labs[idx].a) * localT,
                    b: labs[idx].b + (labs[idx + 1].b - labs[idx].b) * localT
                }));
            } else {
                const c0 = lchs[idx], c1 = lchs[idx + 1];
                L = c0.L + (c1.L - c0.L) * localT;
                C = c0.C + (c1.C - c0.C) * localT;
                h = interpolateHue(c0.h, c1.h, localT, hueDir);
                if (c0.C < 1e-3 && c1.C >= 1e-3) h = c1.h;
                if (c1.C < 1e-3 && c0.C >= 1e-3) h = c0.h;
            }

            const mapped = mapOklchCssColor4(L, C, h, gamutMode);
            lastCusp = mapped.cusp;
            out.push({ hex: rgbToHex(mapped.rgb), rgb: mapped.rgb, clipped: mapped.clipped });
        }
        return { ramp: out, cusp: lastCusp };
    }

    function mulberry32(seed) {
        let a = seed >>> 0;
        return () => {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function extractKMeansPlusPlus(samples, k = 5) {
        if (!samples.length) return [];
        const rng = mulberry32(20260521);
        const centroids = [{ ...samples[Math.floor(rng() * samples.length)] }];

        while (centroids.length < k && centroids.length < samples.length) {
            const dists = samples.map((s) =>
                Math.min(...centroids.map((c) => (s.L - c.L) ** 2 + (s.a - c.a) ** 2 + (s.b - c.b) ** 2))
            );
            const total = dists.reduce((acc, d) => acc + d, 0);
            if (total === 0) break;
            let pick = rng() * total;
            let chosen = samples[samples.length - 1];
            for (let i = 0; i < dists.length; i++) {
                pick -= dists[i];
                if (pick <= 0) { chosen = samples[i]; break; }
            }
            centroids.push({ ...chosen });
        }

        for (let iter = 0; iter < 6; iter++) {
            const sums = centroids.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
            for (let i = 0; i < samples.length; i++) {
                const s = samples[i];
                let bestIdx = 0, bestD = Infinity;
                for (let j = 0; j < centroids.length; j++) {
                    const c = centroids[j];
                    const d = (s.L - c.L) ** 2 + (s.a - c.a) ** 2 + (s.b - c.b) ** 2;
                    if (d < bestD) { bestD = d; bestIdx = j; }
                }
                sums[bestIdx].L += s.L; sums[bestIdx].a += s.a; sums[bestIdx].b += s.b; sums[bestIdx].n += 1;
            }
            for (let j = 0; j < centroids.length; j++) {
                if (sums[j].n > 0) {
                    centroids[j] = { L: sums[j].L / sums[j].n, a: sums[j].a / sums[j].n, b: sums[j].b / sums[j].n };
                }
            }
        }

        return centroids.map((lab) => {
            const lch = oklabToOklch(lab);
            return rgbToHex(mapOklchCssColor4(lch.L, lch.C, lch.h, "css4_cusp").rgb);
        });
    }

    function renderTagFilters() {
        const tags = ["all", ...new Set(WADA_DATA.flatMap((p) => p.tags))];
        const frag = document.createDocumentFragment();
        tags.forEach((tag) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "chip" + (currentTagFilter === tag ? " is-active" : "");
            btn.textContent = tag === "all" ? "Tất cả" : tag;
            btn.addEventListener("click", () => {
                currentTagFilter = tag;
                renderTagFilters();
                renderFilteredPalettes();
            });
            frag.appendChild(btn);
        });
        el.tagFilterBar.replaceChildren(frag);
    }

    function renderPalettesGrid(items, titleText) {
        el.resultsTitle.textContent = titleText;
        el.resultsCount.textContent = `${items.length} tổ hợp`;

        if (!items.length) {
            const empty = document.createElement("p");
            empty.className = "card-subtitle";
            empty.textContent = "Không tìm thấy tổ hợp màu phù hợp với bộ lọc hiện tại.";
            el.palettesGrid.replaceChildren(empty);
            return;
        }

        const frag = document.createDocumentFragment();
        items.forEach(({ pal, scoreLabel }) => {
            const card = document.createElement("article");
            card.className = "palette-card" + (pal.id === selectedPalette.id ? " is-selected" : "");

            const top = document.createElement("div");
            top.className = "palette-top";
            const badge = document.createElement("span");
            badge.className = "palette-num";
            badge.textContent = scoreLabel ? `${pal.num} • ${scoreLabel}` : pal.num;
            const previewBtn = document.createElement("button");
            previewBtn.type = "button";
            previewBtn.className = "btn btn-outline btn-sm";
            previewBtn.textContent = "Xem trước";
            previewBtn.addEventListener("click", () => {
                updatePreview(pal);
                renderFilteredPalettes();
            });
            top.append(badge, previewBtn);

            const heading = document.createElement("h3");
            heading.className = "palette-name";
            heading.textContent = pal.nameVI;

            const strip = document.createElement("div");
            strip.className = "palette-strip";
            pal.colors.forEach((rawHex) => {
                const safeHex = sanitizeHexColor(rawHex);
                const sw = document.createElement("button");
                sw.type = "button";
                sw.style.backgroundColor = safeHex;
                sw.title = `Sao chép ${safeHex}`;
                sw.setAttribute("aria-label", `Sao chép mã màu ${safeHex}`);
                sw.addEventListener("click", () => copyText(safeHex));
                strip.appendChild(sw);
            });

            const tagsWrap = document.createElement("div");
            tagsWrap.className = "palette-tags";
            pal.tags.forEach((tag) => {
                const t = document.createElement("span");
                t.textContent = `#${tag}`;
                tagsWrap.appendChild(t);
            });

            card.append(top, heading, strip, tagsWrap);
            frag.appendChild(card);
        });
        el.palettesGrid.replaceChildren(frag);
    }

    function renderFilteredPalettes(titleOverride) {
        const q = currentSearchQuery.trim().toLowerCase();
        const filtered = currentRankedList.filter(({ pal }) => {
            const matchTag = currentTagFilter === "all" || pal.tags.includes(currentTagFilter);
            const haystack = `${pal.num} ${pal.nameVI} ${pal.tags.join(" ")} ${pal.colors.join(" ")}`.toLowerCase();
            return matchTag && (!q || haystack.includes(q));
        });
        const title = titleOverride || (q ? `Kết quả tìm kiếm: "${currentSearchQuery.trim()}"` : "Danh sách phối màu Sanzo Wada");
        renderPalettesGrid(filtered, title);
    }

    function updatePreview(pal) {
        selectedPalette = pal;
        const c1 = sanitizeHexColor(pal.colors[0]);
        const c2 = sanitizeHexColor(pal.colors[1] || bestTextColorForBg(c1));
        const posterText = wcagContrast(c1, c2) >= 3.0 ? c2 : bestTextColorForBg(c1);
        const posterRatio = wcagContrast(c1, posterText);
        const wcagLevel = posterRatio >= 7 ? "AAA" : posterRatio >= 4.5 ? "AA" : posterRatio >= 3 ? "AA Large" : "Thấp";

        el.previewPaletteName.textContent = `${pal.num} — ${pal.nameVI}`;
        el.prevPoster.style.backgroundColor = c1;
        el.prevPoster.style.color = posterText;
        el.prevPosterTag.textContent = "CSS COLOR 4 CUSP";
        el.prevPosterNo.textContent = pal.num;
        el.prevPosterContrast.textContent = `${posterRatio.toFixed(2)}:1`;

        const btnText = bestTextColorForBg(c1);
        el.prevUITag.style.backgroundColor = c1;
        el.prevUITag.style.color = btnText;
        el.prevUIButton.style.backgroundColor = c1;
        el.prevUIButton.style.color = btnText;
        el.prevContrastBadge.textContent = `WCAG: ${posterRatio.toFixed(2)}:1 (${wcagLevel})`;

        const swFrag = document.createDocumentFragment();
        pal.colors.forEach((rawHex) => {
            const hex = sanitizeHexColor(rawHex);
            const rowBtn = document.createElement("button");
            rowBtn.type = "button";
            rowBtn.className = "swatch-row-btn";
            rowBtn.addEventListener("click", () => copyText(hex));

            const left = document.createElement("span");
            left.className = "swatch-left";
            const chip = document.createElement("span");
            chip.className = "swatch-chip-inline";
            chip.style.backgroundColor = hex;
            const code = document.createElement("code");
            code.textContent = hex;
            left.append(chip, code);

            const hint = document.createElement("span");
            hint.className = "swatch-hint";
            hint.textContent = "Copy";
            rowBtn.append(left, hint);
            swFrag.appendChild(rowBtn);
        });
        el.prevSwatchList.replaceChildren(swFrag);

        const rawSteps = parseInt(el.rampSteps.value, 10);
        const steps = ALLOWED_STEPS.has(rawSteps) ? rawSteps : 7;
        const rampMode = ALLOWED_RAMP_MODES.has(el.rampMode.value) ? el.rampMode.value : "oklch_hue_arc";
        const gamutMode = ALLOWED_GAMUT_MODES.has(el.gamutMode.value) ? el.gamutMode.value : "css4_cusp";
        const hueDir = ALLOWED_HUE_DIRS.has(el.hueDirection.value) ? el.hueDirection.value : "shortest";

        const { ramp, cusp } = generateRamp(pal.colors, steps, rampMode, gamutMode, hueDir);
        currentRamp = ramp;

        el.cuspReadout.textContent = `Cusp: L=${cusp.L.toFixed(2)}, C=${cusp.C.toFixed(2)}`;
        el.clippedReadout.textContent = `Mapped: ${ramp.filter((x) => x.clipped).length}/${steps}`;

        el.rampBar.style.gridTemplateColumns = `repeat(${steps}, minmax(0, 1fr))`;
        const barFrag = document.createDocumentFragment();
        const metaFrag = document.createDocumentFragment();
        ramp.forEach((stop) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "ramp-stop";
            b.style.backgroundColor = stop.hex;
            b.title = `Sao chép ${stop.hex}`;
            b.setAttribute("aria-label", `Sao chép màu ramp ${stop.hex}`);
            b.addEventListener("click", () => copyText(stop.hex));
            barFrag.appendChild(b);

            const pill = document.createElement("button");
            pill.type = "button";
            pill.className = "ramp-pill" + (stop.clipped ? " is-clipped" : "");
            pill.textContent = stop.clipped ? `${stop.hex}*` : stop.hex;
            pill.addEventListener("click", () => copyText(stop.hex));
            metaFrag.appendChild(pill);
        });
        el.rampBar.replaceChildren(barFrag);
        el.rampMeta.replaceChildren(metaFrag);

        if (sourceImage) applyPaletteToAttachedImage();
    }

    function calculateMatches() {
        clearError();
        const rawHex = el.baseColorHex.value.trim();
        if (!isValidHex6(rawHex)) {
            showError("INP", "Mã HEX không hợp lệ. Vui lòng nhập đúng 6 ký tự thập lục phân (0–9, A–F).");
            return;
        }
        const method = ALLOWED_CALC_METHODS.has(el.calcMethod.value) ? el.calcMethod.value : "de2000";
        const baseHex = sanitizeHexColor(rawHex);
        el.baseColorPicker.value = baseHex;
        el.baseColorHex.value = baseHex.slice(1);

        const baseRgb = hexToRgb(baseHex);
        const baseLab = rgbToLab(baseRgb);
        const baseOk = rgbToOklab(baseRgb);
        const baseLch = oklabToOklch(baseOk);
        const compHue = (baseLch.h + 180) % 360;

        const ranked = WADA_DATA.map((pal) => {
            if (method === "de2000") {
                const minDe = Math.min(...pal.colors.map((c) => deltaE2000(baseLab, rgbToLab(hexToRgb(c)))));
                return { pal, score: minDe, scoreLabel: `ΔE00 ${minDe.toFixed(1)}` };
            }
            if (method === "oklab") {
                const minD = Math.min(...pal.colors.map((c) => {
                    const o = rgbToOklab(hexToRgb(c));
                    return Math.hypot(baseOk.L - o.L, baseOk.a - o.a, baseOk.b - o.b);
                }));
                return { pal, score: minD, scoreLabel: `OK ${minD.toFixed(3)}` };
            }
            if (method === "harmony_contrast") {
                const minHueDist = Math.min(...pal.colors.map((c) => {
                    const lch = oklabToOklch(rgbToOklab(hexToRgb(c)));
                    const dh = Math.abs(((lch.h - compHue + 540) % 360) - 180);
                    return dh / 180 - Math.abs(lch.L - baseLch.L) * 0.4;
                }));
                return { pal, score: minHueDist + (pal.tags.includes("tương phản") ? -0.15 : 0), scoreLabel: "Contrast" };
            }
            const minEarth = Math.min(...pal.colors.map((c) => {
                const o = rgbToOklab(hexToRgb(c));
                return Math.hypot(baseOk.L - o.L, baseOk.a - o.a, baseOk.b - o.b);
            }));
            return { pal, score: minEarth + ((pal.tags.includes("đất") || pal.tags.includes("shōwa")) ? -0.18 : 0.12), scoreLabel: "Shōwa" };
        }).sort((a, b) => a.score - b.score);

        currentRankedList = ranked;
        currentTagFilter = "all";
        renderTagFilters();
        renderPalettesGrid(ranked.slice(0, 6), `Top 6 tổ hợp khớp ${baseHex}`);
        updatePreview(ranked[0].pal);
        showToast(`Đã khớp màu ${baseHex}`);
    }

    function sampleLutLinear(lut, t) {
        if (lut.length === 1) return lut[0];
        const scaled = Math.max(0, Math.min(1, t)) * (lut.length - 1);
        const i0 = Math.floor(scaled), i1 = Math.min(lut.length - 1, i0 + 1), f = scaled - i0;
        return {
            r: lut[i0].r + (lut[i1].r - lut[i0].r) * f,
            g: lut[i0].g + (lut[i1].g - lut[i0].g) * f,
            b: lut[i0].b + (lut[i1].b - lut[i0].b) * f
        };
    }

    function applyPaletteToAttachedImage() {
        if (!sourceImage) return;
        const canvas = el.gradeCanvas;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return showError("CVS", "Trình duyệt không hỗ trợ Canvas 2D.");

        const scale = Math.min(1, MAX_CANVAS_DIM / Math.max(sourceImage.width, sourceImage.height));
        const width = Math.max(1, Math.round(sourceImage.width * scale));
        const height = Math.max(1, Math.round(sourceImage.height * scale));
        canvas.width = width;
        canvas.height = height;

        ctx.drawImage(sourceImage, 0, 0, width, height);
        const orig = ctx.getImageData(0, 0, width, height);
        const out = ctx.createImageData(width, height);

        const mode = ALLOWED_GRADE_MODES.has(el.gradeMode.value) ? el.gradeMode.value : "ramp_lut";
        const strength = Math.max(0, Math.min(100, parseInt(el.gradeStrength.value, 10) || 0)) / 100;
        const split = Math.max(0, Math.min(100, parseInt(el.splitSlider.value, 10) || 0)) / 100;
        const lut = currentRamp.length ? currentRamp.map((x) => x.rgb) : selectedPalette.colors.map(hexToRgb);
        const basePaletteRgb = selectedPalette.colors.map(hexToRgb);

        for (let i = 0; i < orig.data.length; i += 4) {
            const r = orig.data[i], g = orig.data[i + 1], b = orig.data[i + 2], a = orig.data[i + 3];
            const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            let tr = r, tg = g, tb = b;
            if (mode === "ramp_lut") {
                const c = sampleLutLinear(lut, lum);
                tr = c.r; tg = c.g; tb = c.b;
            } else if (mode === "palette_quant") {
                const idx = Math.min(basePaletteRgb.length - 1, Math.floor(lum * basePaletteRgb.length));
                tr = basePaletteRgb[idx].r; tg = basePaletteRgb[idx].g; tb = basePaletteRgb[idx].b;
            } else {
                const c = sampleLutLinear(basePaletteRgb, lum);
                tr = r * 0.52 + c.r * 0.48; tg = g * 0.52 + c.g * 0.48; tb = b * 0.52 + c.b * 0.48;
            }
            out.data[i] = Math.round(r * (1 - strength) + tr * strength);
            out.data[i + 1] = Math.round(g * (1 - strength) + tg * strength);
            out.data[i + 2] = Math.round(b * (1 - strength) + tb * strength);
            out.data[i + 3] = a;
        }

        gradedImageData = { orig, out, width, height };
        renderSplitCanvas(split);
        el.btnApplyGrade.disabled = false;
        el.btnDownloadImg.disabled = false;
    }

    function renderSplitCanvas(split) {
        if (!gradedImageData) return;
        const ctx = el.gradeCanvas.getContext("2d");
        if (!ctx) return;
        const { orig, out, width, height } = gradedImageData;
        const splitX = Math.round(width * Math.max(0, Math.min(1, split)));
        ctx.putImageData(orig, 0, 0);
        if (splitX > 0) ctx.putImageData(out, 0, 0, 0, 0, splitX, height);
        if (splitX > 0 && splitX < width) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(splitX + 0.5, 0);
            ctx.lineTo(splitX + 0.5, height);
            ctx.lineWidth = 2;
            ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
            ctx.stroke();
            ctx.restore();
        }
    }

    async function handleImageFile(file) {
        clearError();
        if (!file) return;
        if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
            showError("UPL", "Tệp ảnh vượt quá giới hạn 10 MB hoặc tệp rỗng.");
            el.imageInput.value = "";
            return;
        }
        if (!ALLOWED_MIME_TYPES.has(file.type)) {
            showError("UPL", "Chỉ chấp nhận PNG, JPEG, WebP hoặc GIF. SVG bị chặn vì lý do bảo mật.");
            el.imageInput.value = "";
            return;
        }

        let detectedMime = null;
        try {
            detectedMime = detectMagicBytes(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
        } catch {
            showError("UPL", "Không thể đọc chữ ký tệp ảnh.");
            el.imageInput.value = "";
            return;
        }
        if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
            showError("UPL", "Chữ ký nhị phân (magic bytes) không khớp định dạng ảnh hợp lệ.");
            el.imageInput.value = "";
            return;
        }

        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS) {
                showError("UPL", "Độ phân giải ảnh vượt ngưỡng an toàn 36 MP.");
                el.imageInput.value = "";
                return;
            }
            sourceImage = img;
            el.gradeEmptyHint.classList.add("hidden");
            el.gradeCanvas.classList.remove("hidden");
            el.fileMeta.textContent = `Hợp lệ: ${detectedMime} • ${img.naturalWidth}×${img.naturalHeight}px • ${(file.size / 1024).toFixed(1)} KB`;
            el.fileMeta.classList.add("is-visible");

            const tmp = document.createElement("canvas");
            tmp.width = 56; tmp.height = 56;
            const tctx = tmp.getContext("2d", { willReadFrequently: true });
            if (tctx) {
                tctx.drawImage(img, 0, 0, 56, 56);
                const d = tctx.getImageData(0, 0, 56, 56).data;
                const samples = [];
                for (let i = 0; i < d.length; i += 16) {
                    if (d[i + 3] >= 128) samples.push(rgbToOklab({ r: d[i], g: d[i + 1], b: d[i + 2] }));
                }
                const frag = document.createDocumentFragment();
                extractKMeansPlusPlus(samples, 5).forEach((h) => {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "extracted-btn";
                    btn.style.backgroundColor = h;
                    btn.title = `Khớp màu theo ${h}`;
                    btn.addEventListener("click", () => {
                        el.baseColorHex.value = h.slice(1);
                        el.baseColorPicker.value = h;
                        calculateMatches();
                    });
                    frag.appendChild(btn);
                });
                el.extractedColors.replaceChildren(frag);
            }
            applyPaletteToAttachedImage();
            showToast("Đã kiểm định tệp ảnh và áp phối màu");
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            showError("UPL", "Không thể giải mã tệp ảnh.");
            el.imageInput.value = "";
        };
        img.src = objectUrl;
    }

    function openPolicyModal(key) {
        const copy = POLICY_COPY[key];
        if (!copy) return;
        el.policyModalTitle.textContent = copy.title;
        const frag = document.createDocumentFragment();
        copy.paragraphs.forEach((text) => {
            const p = document.createElement("p");
            p.textContent = text;
            frag.appendChild(p);
        });
        el.policyModalBody.replaceChildren(frag);
        if (typeof el.policyDialog.showModal === "function") el.policyDialog.showModal();
    }

    el.dismissErrorBtn.addEventListener("click", clearError);
    el.menuToggleBtn.addEventListener("click", () => {
        const isOpen = el.mobileNav.classList.toggle("is-open");
        el.menuToggleBtn.setAttribute("aria-expanded", String(isOpen));
    });
    el.mobileNav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
            el.mobileNav.classList.remove("is-open");
            el.menuToggleBtn.setAttribute("aria-expanded", "false");
        });
    });

    function syncSearch(val) {
        currentSearchQuery = val;
        el.globalSearch.value = val;
        el.mobileSearch.value = val;
        renderFilteredPalettes();
    }
    el.globalSearch.addEventListener("input", (e) => syncSearch(e.target.value));
    el.mobileSearch.addEventListener("input", (e) => syncSearch(e.target.value));

    el.baseColorPicker.addEventListener("input", (e) => {
        el.baseColorHex.value = e.target.value.slice(1).toUpperCase();
    });
    el.baseColorHex.addEventListener("keydown", (e) => {
        if (e.key === "Enter") calculateMatches();
    });
    el.btnCalculate.addEventListener("click", calculateMatches);
    el.btnResetView.addEventListener("click", () => {
        currentRankedList = WADA_DATA.map((pal) => ({ pal, score: null }));
        currentTagFilter = "all";
        syncSearch("");
        renderTagFilters();
        renderFilteredPalettes("Danh sách phối màu Sanzo Wada");
        clearError();
    });

    [el.rampSteps, el.gamutMode, el.rampMode, el.hueDirection].forEach((node) => {
        node.addEventListener("change", () => updatePreview(selectedPalette));
    });
    el.btnCopyRamp.addEventListener("click", () => copyText(currentRamp.map((x) => x.hex).join(", ")));

    el.imageInput.addEventListener("change", (e) => handleImageFile(e.target.files ? e.target.files[0] : null));
    el.dropzone.addEventListener("dragover", (e) => { e.preventDefault(); el.dropzone.classList.add("is-dragover"); });
    el.dropzone.addEventListener("dragleave", () => el.dropzone.classList.remove("is-dragover"));
    el.dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        el.dropzone.classList.remove("is-dragover");
        handleImageFile(e.dataTransfer && e.dataTransfer.files ? e.dataTransfer.files[0] : null);
    });

    el.gradeStrength.addEventListener("input", (e) => {
        el.strengthVal.textContent = `${Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0))}%`;
        applyPaletteToAttachedImage();
    });
    el.gradeMode.addEventListener("change", applyPaletteToAttachedImage);
    el.btnApplyGrade.addEventListener("click", applyPaletteToAttachedImage);
    el.splitSlider.addEventListener("input", (e) => {
        const v = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
        el.splitVal.textContent = `${v}%`;
        renderSplitCanvas(v / 100);
    });
    el.btnDownloadImg.addEventListener("click", () => {
        if (!gradedImageData) return;
        el.gradeCanvas.toBlob((blob) => {
            if (!blob) return showError("EXP", "Không thể xuất tệp PNG.");
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            const slug = sanitizeFilenameSlug(selectedPalette.num);
            link.download = `sanzo-wada-${slug}.png`;
            link.href = url;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast(`Đã xuất sanzo-wada-${slug}.png`);
        }, "image/png");
    });

    document.querySelectorAll("[data-modal]").forEach((btn) => {
        btn.addEventListener("click", () => openPolicyModal(btn.dataset.modal));
    });
    el.closePolicyBtn.addEventListener("click", () => el.policyDialog.close());
    el.confirmPolicyBtn.addEventListener("click", () => el.policyDialog.close());
    el.policyDialog.addEventListener("click", (e) => {
        if (e.target === el.policyDialog) el.policyDialog.close();
    });

    renderTagFilters();
    renderFilteredPalettes("Danh sách phối màu Sanzo Wada");
    updatePreview(selectedPalette);
})();