# 3PSTEM Full Ecosystem Deployment Guide (Proxmox)

คู่มือ deploy ระบบ 3PSTEM (`v3.0.0`) ร่วมกับ Nexus Portal, 3PMock และ NET-LINK บนเครื่อง Proxmox โดยใช้เส้นทาง (`cd` path) จริงของแต่ละบริการ

## Directory Map บน Proxmox

| บริการ | Repository (GitHub) | Path จริงบน Proxmox | Port | URL ปลายทาง |
|---|---|---|---|---|
| **Nexus Central Portal** | `ThepCoding-ux/docker-hub-nexus-portal` | `/opt/nexus-portal` | `3005` | `https://tpwork.site` |
| **3PMock Back-Office** | `ThepCoding-ux/docker-hub-3pmock` | `/opt/3pmock` | `3090` | `https://mock.tpwork.site` |
| **3PSTEM Workbench** | `ThepCoding-ux/3PSTEM` | `/opt/3pstem` | `3096` | `https://stem.tpwork.site` |
| **NET-LINK Knowledge Hub** | `ThepCoding-ux/docker-hub-edge-obsidian-hub` | `/root/edge-obsidian-hub` | `3080` | `https://net-link.tpwork.site` |
| **3PApply Study Runner** | `ThepCoding-ux/docker-hub-3papply` | `/opt/3papply` | `3095` | `https://apply.tpwork.site` |

> [!IMPORTANT]
> **ต้องหยุดและลบ container `3pstem` ตัวเก่าใน `/opt/3pmock` ก่อน** (`docker compose --profile stem stop 3pstem`) มิฉะนั้นจะชนพอร์ต `3096` กับ repo แยก `/opt/3pstem`

---

## 0. สำรองฐานข้อมูล SQLite ก่อน Deploy

```bash
BACKUP_DIR="/root/backups/stem-v3-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

# 1) Nexus Portal
[ -f /opt/nexus-portal/data/portal.db ] && cp -a /opt/nexus-portal/data/portal.db "$BACKUP_DIR/portal.db"
[ -f /opt/nexus-portal/portal.db ] && cp -a /opt/nexus-portal/portal.db "$BACKUP_DIR/portal.db"

# 2) 3PMock
[ -f /opt/3pmock/data/3pmock_v5.db ] && cp -a /opt/3pmock/data/3pmock_v5.db "$BACKUP_DIR/3pmock_v5.db"

# 3) NET-LINK Knowledge Hub
[ -f /root/edge-obsidian-hub/data/encrypted_hdd/knowledge_hub.db ] && cp -a /root/edge-obsidian-hub/data/encrypted_hdd/knowledge_hub.db "$BACKUP_DIR/knowledge_hub.db"

ls -lh "$BACKUP_DIR"
```

---

## 1. ตรวจสอบ `.env` ของแต่ละบริการ

| Path | ตัวแปรที่ต้องมี |
|---|---|
| `/opt/nexus-portal/.env` | `AES_MASTER_KEY`, `JWT_SECRET`, `COOKIE_DOMAIN=.tpwork.site`, `COOKIE_SECURE=true`, `STEM_VAULT_BRIDGE_TOKEN` (ค่าเดียวกับ 3PMock — หากเว้นว่างจะใช้ `agent_api_key` อัตโนมัติ), Gemini API keys ใน Nexus Vault |
| `/opt/3pmock/.env` | `STEM_VAULT_BRIDGE_TOKEN` (ค่าเดียวกับ Nexus — หากเว้นว่างจะ fallback ใช้ `settings.gemini_api_key` ของ 3PMock อัตโนมัติ), `STEM_WORKER_TOKEN` (ค่าเดียวกับ NET-LINK), `CENTRAL_PORTAL_URL=https://tpwork.site`, `CENTRAL_PORTAL_INTERNAL_URL=http://192.168.1.50:3005`, `STEM_NEXUS_INTERNAL_URL=http://192.168.1.50:3005`, `STEM_AI_MONTHLY_THB=40` |
| `/opt/3pstem/.env` | `PORT=3096`, `PUBLIC_BASE_URL=https://stem.tpwork.site`, `CENTRAL_PORTAL_URL=https://tpwork.site`, `CENTRAL_PORTAL_INTERNAL_URL=http://192.168.1.50:3005`, `MOCK_API_INTERNAL_URL=http://192.168.1.50:3090`, `PORTAL_WIDGET_URL=https://tpwork.site/public/nexus-noggon.js` |
| `/root/edge-obsidian-hub/.env` | `STEM_WORKER_TOKEN` (ค่าเดียวกับ 3PMock), `STEM_MOCK_INTERNAL_URL=http://192.168.1.50:3090`, `ENCRYPTION_KEY` (ค่าเดิมห้ามเปลี่ยน), `JWT_SECRET` |

---

## 2. Build และ Deploy ตามลำดับ (ใช้ `cd` Path จริง)

### 2.1 Nexus Central Portal (`/opt/nexus-portal`)

```bash
cd /opt/nexus-portal
git fetch origin --tags
git checkout main
git pull origin main
docker compose config --quiet
docker compose up -d --build nexus-portal
```

### 2.2 3PMock Back-Office (`/opt/3pmock` — ปิด `3pstem` ตัวเดิมก่อน)

```bash
cd /opt/3pmock
docker compose --profile stem stop 3pstem 2>/dev/null || true
docker compose --profile stem rm -f 3pstem 2>/dev/null || true
git fetch origin --tags
git checkout main
git pull origin main
docker compose config --quiet
docker compose up -d --build 3pmock
```

### 2.3 Standalone 3PSTEM (`/opt/3pstem`)

สำหรับครั้งแรก ให้ clone repo ก่อนแล้วจึง build:

```bash
# เฉพาะครั้งแรกที่ยังไม่มี /opt/3pstem
git clone https://github.com/ThepCoding-ux/3PSTEM.git /opt/3pstem

cd /opt/3pstem
git fetch origin --tags
git checkout main
git pull origin main

# สร้าง .env หากยังไม่มี
cat <<'EOF' > /opt/3pstem/.env
PORT=3096
PUBLIC_BASE_URL=https://stem.tpwork.site
CENTRAL_PORTAL_URL=https://tpwork.site
CENTRAL_PORTAL_INTERNAL_URL=http://192.168.1.50:3005
MOCK_API_INTERNAL_URL=http://192.168.1.50:3090
PORTAL_WIDGET_URL=https://tpwork.site/public/nexus-noggon.js
EOF

docker compose config --quiet
docker compose up -d --build 3pstem
```

### 2.4 NET-LINK Knowledge Hub (`/root/edge-obsidian-hub`)

```bash
cd /root/edge-obsidian-hub
git fetch origin --tags
git checkout main
git pull origin main
docker compose config --quiet
docker compose up -d --build edge-obsidian-hub
```

---

## 3. Cloudflare Tunnel & ตรวจสอบหลัง Deploy

1. ตรวจสอบ Cloudflare Tunnel สำหรับ `stem.tpwork.site` ให้ชี้ไปที่ `http://<IP ของ Proxmox CT>:3096` (หรือ `http://192.168.1.50:3096`)
2. ตรวจสอบ health, logs และ sandbox endpoints บนเครื่อง Proxmox:

```bash
docker logs nexus-central-portal --tail 25
curl -s http://127.0.0.1:3005/api/status | head -c 200 && echo
curl -s http://127.0.0.1:3090/health && echo
curl -s http://127.0.0.1:3096/health && echo
curl -sI http://127.0.0.1:3096/widget-sandbox.html | head -n 8
curl -sI http://127.0.0.1:3096/sandbox-libs/three/three.module.min.js | head -n 6
```

3. ทดสอบใช้งานจริงผ่านเบราว์เซอร์ (`v3.0.0`):
   - เปิด `https://tpwork.site` → ตรวจว่าโหลดหน้า dashboard ได้ปกติไม่เกิด HTTP 500 และเห็นการ์ด **3PSTEM Workbench** (`https://stem.tpwork.site`)
   - เปิด `https://stem.tpwork.site` → ตรวจ Masthead แถวเดียว + Liquid Glass Dock, Constellation Filament Graph (`01`), อัปโหลด/ซ่อนงานค้าง (`02`), CALYSTRIA 3D Surface 10 presets & Bio Pathway zoom (`03`), ศูนย์นำเข้า CSV/JSON 10,000+ ข้อ + Sync คลัง 3PMock (`นำเข้าคลัง / CSV / AI`), และจัดการเพิ่ม/ลบวิชา-บทในแถบซ้ายได้ทันที
   - เปิด `https://mock.tpwork.site/import` และ `/library` → ทดสอบ Sync เข้าสู่สารบัญ 3PSTEM หรืออัปโหลด CSV/JSON ชุดใหญ่ได้ต่อเนื่อง

---

## 4. อัปเดต v3.1.0: NuminaMath-CoT (859,594 ข้อ), สนามสอบ PDF & OneClickMath UX/UI

> **หมายเหตุ:** รีlease `v3.1.0` แก้ไขเฉพาะ `docker-hub-3pmock` และ `3PSTEM` (ไม่จำเป็นต้อง rebuild `nexus-portal` หรือ `edge-obsidian-hub` เพิ่มเติมหากรัน `v3.0.0` อยู่แล้ว)

### 4.1 อัปเดตบริการ on Proxmox (`cd` path จริง)

```bash
# 1. Back up SQLite before rebuilding
mkdir -p /root/backups/v31-$(date +%Y%m%d)
sqlite3 /opt/3pmock/data/3pmock_v5.db ".backup /root/backups/v31-$(date +%Y%m%d)/3pmock_v5.db"

# 2. Rebuild 3PMock (เพิ่ม math.number_theory, FTS5, 860K Archive API & PDF Booklets Auto-Extract)
cd /opt/3pmock
git pull --ff-only origin main
docker compose up -d --build 3pmock

# 3. Rebuild 3PSTEM Frontend (OneClick Light theme, Quest Path, Exam Arena, 10-Preset 3D fix)
cd /opt/3pstem
git pull --ff-only origin main
docker compose up -d --build 3pstem
```

### 4.2 นำเข้าชุดข้อสอบ NuminaMath-CoT (859,594 ข้อ) + Hendrycks MATH แบบ Streaming

เนื่องจาก `./data` ถูก bind-mount เข้าที่ `/app/data` ของ container `3pmock-backoffice` อยู่แล้ว แนะนำให้รันสคริปต์สตรีมจากเครื่อง Proxmox Host โดยใช้ Python venv แยก (ประหยัด RAM < 300 MB ไม่เพิ่มขนาด Docker image):

```bash
cd /opt/3pmock
python3 -m venv .venv-hf
.venv-hf/bin/pip install --upgrade pip pyarrow

# 1. สตรีมทั้ง 859,594 ข้อของ project-numina/NuminaMath-CoT ลง numina_archive.db (FTS5)
#    พร้อมโปรโมตข้อสอบระดับแข่งขัน (~25,000 ข้อ: olympiads, amc_aime, cn_k12, math) เข้าคลังฝึกหลักอัตโนมัติ
.venv-hf/bin/python scripts/import-hf-math.py \
  --dataset project-numina/NuminaMath-CoT \
  --archive-db ./data/numina_archive.db \
  --active-db ./data/3pmock_v5.db \
  --promote-core \
  --core-limit 25000

# 2. (ทางเลือก) นำเข้า hendrycks/competition_math (12,500 ข้อ พร้อม Level 1–5) เข้าทั้งคลัง Archive และคลังฝึก
.venv-hf/bin/python scripts/import-hf-math.py \
  --dataset hendrycks/competition_math \
  --archive-db ./data/numina_archive.db \
  --active-db ./data/3pmock_v5.db \
  --promote-core \
  --core-limit 40000
```

### 4.3 ตรวจหลัง Deploy `v3.1.0`

1. เปิด `https://stem.tpwork.site` → กดปุ่มสลับธีมด้านขวาบนเพื่อสลับ **Dark / OneClick สว่าง / ครีม**
2. หน้า `01 ภาพรวม` → ตรวจเส้นทางการเรียน (Quest Path) และปุ่มสลับ **Constellation Map / ตารางบทเรียน**
3. หน้า `03 Lab` → เปิด **CALYSTRIA 3D Surface Explorer** ในบท Calculus ตรวจว่าเห็นครบทั้ง **10 presets** (`Gaussian + wave` ถึง `Custom`)
4. หน้า `04 โจทย์ & Mock` → ทดสอบ:
   - ตัวกรองความยาก `1.0–10.0` (5 ระดับ) และค้นหา FTS5
   - แท็บ **สนามสอบ PDF** → อัปโหลดไฟล์ PDF ข้อสอบ สอวน./TMO/A-Level แล้วตรวจว่าสถานะเปลี่ยนเป็นเข้าคิว/สกัดอัตโนมัติและเปิด Dual-Tab (`ข้อสอบ PDF | เฉลยละเอียด PDF | โจทย์ที่สกัดลงคลัง`) ได้
   - แท็บ **คลัง 860K (NuminaMath)** → ค้นหา FTS5 และกดโปรโมตโจทย์เพิ่มเติมเข้าคลังฝึกได้ทันที

---

## 5. อัปเดต v3.2.0: 3PApply-Grade Focus Exam Runner, Smart Sets & แก้การซ้อนทับ Constellation

### 5.1 อัปเดตบริการ on Proxmox

```bash
# 1. สำรอง SQLite ก่อน Rebuild
mkdir -p /root/backups/v32-$(date +%Y%m%d)
sqlite3 /opt/3pmock/data/3pmock_v5.db ".backup /root/backups/v32-$(date +%Y%m%d)/3pmock_v5.db"

# 2. Rebuild 3PMock (Smart Sets API, /self-grade, LaTeX fraction grading)
cd /opt/3pmock
git pull --ff-only origin main
docker compose up -d --build 3pmock

# 3. Rebuild 3PSTEM (Fullscreen Focus Runner, Scratchpad แยกข้อ, Constellation & filter UI fix)
cd /opt/3pstem
git pull --ff-only origin main
docker compose up -d --build 3pstem
```

### 5.2 (เฉพาะกรณีพบ error ใน /opt/nexus-portal) แก้ branch divergent & ตรวจ integrity ของ portal.db

หาก `git pull` บน `/opt/nexus-portal` แจ้ง *divergent branches* หรือ `http://127.0.0.1:3005/api/status` แจ้ง `database disk image is malformed`:

```bash
# แก้ git pull ใน /opt/nexus-portal ให้ตาม origin/main อย่างปลอดภัย
cd /opt/nexus-portal
git fetch origin --tags
git branch "backup-local-$(date +%Y%m%d)"
git reset --hard origin/main
docker compose up -d --build nexus-portal

# ตรวจความสมบูรณ์ของ portal.db แล้วกู้คืนถ้าเสียหาย (หลังหยุด nexus-portal ชั่วคราว)
sqlite3 /opt/nexus-portal/data/portal.db "PRAGMA integrity_check;"
```

### 5.3 คำสั่ง mirror สำหรับชุด hendrycks/competition_math

`NuminaMath-CoT` (859,594 ข้อ) มีข้อสอบชุด MATH รวมอยู่ด้วยแล้ว และหากต้องการสตรีมชุด `competition_math` แยกเพิ่มเติม สามารถใช้:

```bash
cd /opt/3pmock
.venv-hf/bin/python scripts/import-hf-math.py \
  --dataset qwedsacf/competition_math \
  --archive-db ./data/numina_archive.db \
  --active-db ./data/3pmock_v5.db \
  --promote-core \
  --core-limit 40000
```


---

## 6. v3.3.0 — Auto-Render LaTeX, Adaptive Split Studio, Lab Potential Queue, 2-Stage Translation & Dynamic Graph

**v3.3.0** upgrades `/opt/3pmock`, `/opt/3pstem`, and `/opt/3papply` (no changes required on `nexus-portal` or `edge-obsidian-hub`):

- **3PMock (`v3.3.0`)**: Repairs raw `\$...\$`, AoPS `\textbf{(A)}` / `cn_k12` MCQ options & real Proof (`freehand`) promotion (`scripts/repair-stem-bank.py` & `POST /api/v1/stem/archive/promote-proofs`), adds cached 2-stage Thai translation (`stem_question_translations`), adds **Lab Potential Queue** (`/lab-queue` + per-question `question_id` diagram attachment), and dynamic graph endpoints (`/hub/graph`, `/hub/graph/links`).
- **3PSTEM (`v3.3.0`)**: Adaptive Focus Runner (clean centered card expanding into 58% Left Visual Stage + 42% Right 3-Tab Panel), display-time `StemMath` fraction/delimiters normalization, global Auto-Lab + Lab Potential Queue UI (`lab-queue.js` / `auto-lab.js`), and upgraded `Planetary / Neural Net / Obsidian Mesh` overview graph.
- **3PApply (`v3.3.0` tag / UI separation)**: Fixes broken `<script>` delimiter in `index.html`, upgrades `stem-math.js`, and separates massive bulk imported collections (`NuminaMath` / `>=1000` rows) cleanly from curated sets while linking to `https://stem.tpwork.site`.

### Rebuild on Proxmox (`v3.3.0`)

```bash
BACKUP_DIR="/root/backups/stem-v3.3.0-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
[ -f /opt/3pmock/data/3pmock_v5.db ] && cp -a /opt/3pmock/data/3pmock_v5.db "$BACKUP_DIR/3pmock_v5.db"
[ -f /opt/3pmock/data/numina_archive.db ] && cp -a /opt/3pmock/data/numina_archive.db "$BACKUP_DIR/numina_archive.db"

# 1) 3PMock Back-Office (/opt/3pmock)
cd /opt/3pmock
git fetch origin --tags
git checkout main
git pull origin main
docker compose config --quiet
docker compose up -d --build 3pmock

# 2) Repair already-imported math delimiter / MCQ formatting & promote 1,000 real Proof problems
docker exec 3pmock-backoffice python3 /app/scripts/repair-stem-bank.py \
  --active-db /app/data/3pmock_v5.db \
  --archive-db /app/data/numina_archive.db \
  --promote-proofs 1000

# 3) Standalone 3PSTEM (/opt/3pstem)
cd /opt/3pstem
git fetch origin --tags
git checkout main
git pull origin main
docker compose config --quiet
docker compose up -d --build 3pstem

# 4) 3PApply (/opt/3papply)
cd /opt/3papply
git fetch origin --tags
git checkout main
git pull origin main
docker compose config --quiet
docker compose up -d --build 3papply
```

### Verify Health

```bash
curl -s https://stem.tpwork.site/health && echo
curl -s http://127.0.0.1:3096/health && echo
```

---

## 7. v3.4.0 — Real-Data Sidebar, 3PMock Collections, Archive Speed Indexes, 1-Click Practice & Dynamic Graph

### สาเหตุของ `HTTP_404` บน `/bff/lab-queue` และ `/bff/archive/promote-proofs` บน Proxmox

ในรีโป `docker-hub-3pmock` ไฟล์ `data/3pmock_v5.db` ถูก track อยู่ใน Git และมีการอัปเดตโดยงาน Auto Backup บน Proxmox ทำให้เมื่อรัน `git pull origin main` ใน `/opt/3pmock` คำสั่ง pull จะถูกปฏิเสธเพื่อป้องกันการเขียนทับไฟล์ DB ส่งผลให้ container `3pmock-backoffice` ยังคงรันโค้ดเวอร์ชันเก่ากว่า Frontend `3PSTEM` (`v3.3.0`/`v3.4.0`) และตอบ `404 Not Found` สำหรับ route ใหม่

### ขั้นตอนอัปเกรด Proxmox อย่างปลอดภัย (รักษาข้อมูล `3pmock_v5.db` จริงไว้ 100%)

หมายเหตุ: `v3.4.0` แก้ไขเฉพาะ `docker-hub-3pmock` และ `3PSTEM` (ไม่ต้อง build `3papply`, `nexus-portal`, หรือ `edge-obsidian-hub` ใหม่)

```bash
# 1) หยุด 3pmock ชั่วคราวแล้วสำรอง SQLite + WAL files ก่อนดึงโค้ด
cd /opt/3pmock
docker compose stop 3pmock

BACKUP_DIR="/root/backups/stem-v3.4.0-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
for f in /opt/3pmock/data/3pmock_v5.db* /opt/3pmock/data/numina_archive.db*; do
  [ -e "$f" ] && cp -a "$f" "$BACKUP_DIR/"
done

# 2) ล้างสถานะไฟล์ .db ที่ Git track ไว้ชั่วคราว แล้ว pull v3.4.0 (ต้องคืนไฟล์ DB จริงในขั้นถัดไปทันที)
git checkout -- data/
git fetch origin --tags
git checkout main
git pull --ff-only origin main || git reset --hard origin/main

# 3) คืนฐานข้อมูลจริงจาก Backup กลับมาและสั่ง git ไม่ให้ track การเปลี่ยนแปลง .db ภายในเครื่อง
cp -a "$BACKUP_DIR/3pmock_v5.db" /opt/3pmock/data/3pmock_v5.db
rm -f /opt/3pmock/data/3pmock_v5.db-wal /opt/3pmock/data/3pmock_v5.db-shm
git update-index --skip-worktree data/3pmock_v5.db 2>/dev/null || true

# 4) Build & start 3pmock v3.4.0 และสร้าง Composite Indexes 4 ตัวบน numina_archive.db
docker compose config --quiet
docker compose up -d --build 3pmock
docker exec 3pmock-backoffice python3 /app/scripts/repair-stem-bank.py \
  --active-db /app/data/3pmock_v5.db \
  --archive-db /app/data/numina_archive.db \
  --promote-proofs 1000

# 5) อัปเดต Standalone 3PSTEM เป็น v3.4.0
cd /opt/3pstem
git fetch origin --tags
git checkout main
git pull --ff-only origin main
docker compose config --quiet
docker compose up -d --build 3pstem

# 6) ตรวจสอบ Health และ Version v3.4.0 ทั้งสองฝั่ง
curl -s http://127.0.0.1:3096/health && echo
curl -s https://stem.tpwork.site/health && echo
```

---

## 8. v3.5.0 — Performance Architecture, Chunk/Distance-View Loading, Spinners/Skeletons & HTTP 502 Fix

### สิ่งที่แก้ไขใน `v3.5.0`

1. **แก้ `HTTP_502` ถาวร (`docker-hub-3pmock` + `3PSTEM`)**:
   - แก้ SQL Self-Join $O(N^2)$ ใน `GET /api/v1/stem/hub/graph` ที่เคยค้าง event loop ของ `3pmock-backoffice` เมื่อมีโจทย์ >33,000 ข้อ ด้วย CTE Pre-aggregation เหลือ < 10 ms
   - เพิ่ม **NET-LINK 30s Circuit Breaker** ใน `stemRoutes.js` พร้อม Multi-URL Fallback และลด Timeout ฝั่งอ่านเหลือ 2.5–4.5s เพื่อไม่ให้ค้างนาน 20s เวลาระบบตำราไม่ตอบกลับ
   - ลด BFF Timeout ใน `3PSTEM/server.js` เหลือ 25s (และ 90s สำหรับงานหนัก) ให้อยู่ต่ำกว่า 100s Origin Timeout ของ Cloudflare Tunnel พร้อมแปลง Upstream Error ที่ไม่ใช่ JSON เป็น `{ ok: false, error: 'MOCK_UNAVAILABLE' }`
   - แก้ **Prompt Bridge (`hub.js`)**: ใช้ `AbortController` ยกเลิกคำขอเก่า, เลือกบทอัตโนมัติเมื่อเปิดจากหน้า Overview, แสดง Spin-Wheel ระหว่างสร้าง, ไม่บล็อกหาก NET-LINK ล่ม และมีปุ่ม **ลองสร้างใหม่**
2. **เร่งความเร็ว Backend + SSO Verification**:
   - เพิ่ม **Per-Instance SSO Verified-Token Cache (15s TTL) + In-Flight Deduplication** ทั้งใน `3PSTEM/sso.js` และ `docker-hub-3pmock/sso.js` ลดการยิง Nexus Portal จาก ~45 ครั้ง/โหลดหน้า เหลือ **1 ครั้ง**
   - เพิ่ม Composite Indexes 5 ตัวบน `questions` / `error_logs`, `PRAGMA data_version` + `total_changes()` cache ใน `getTaxonomy`, และปรับ `stemSets.js` + `stemLabQueue.js` เป็น Single-Pass CTE (ไม่มี correlated `EXISTS` ซ้ำซ้อน 10 รอบ)
   - ตั้ง `Cache-Control: private, max-age=3600` ให้ Asset แบบมีเวอร์ชัน (`?v=v3-6` และ `/assets/*`)
3. **Chunk Load, Skeletons, Spinners & Distance-View (`public/js/loader.js`)**:
   - เพิ่ม **Top Progress Bar**, **CSS Spin Wheel**, **Shimmer Skeletons** บน `#taxonomy` และ `#content` ทันทีที่เปิดเว็บ
   - เพิ่ม **SWR `sessionStorage` Cache** ให้ `/taxonomy` แสดงสารบัญและหน้าแรกทันทีหลัง Refresh
   - ใช้ **`IntersectionObserver` Distance-View (`240px`)** หน่วงการ mount 3D Surface / Physics / Circuit Labs จนกว่าจะเลื่อนถึง และ **หยุด loop animation (`setPaused`)** อัตโนมัติเมื่อเลื่อนพ้นหน้าจอ
   - ใช้ **Progressive Chunk List** (`StemLoader.mountChunkedList`) ใน Learning Path, Global Lab และ Chapter Lab

### คำสั่ง Deploy `v3.5.0` บน Proxmox

หมายเหตุ: `v3.5.0` แก้ไขเฉพาะ `docker-hub-3pmock` และ `3PSTEM` (ไม่ต้อง build `3papply`, `nexus-portal`, หรือ `edge-obsidian-hub` ใหม่)

```bash
# 1) หยุด 3pmock ชั่วคราวแล้วสำรอง SQLite + WAL files
cd /opt/3pmock
docker compose stop 3pmock

BACKUP_DIR="/root/backups/stem-v3.5.0-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
for f in /opt/3pmock/data/3pmock_v5.db* /opt/3pmock/data/numina_archive.db*; do
  [ -e "$f" ] && cp -a "$f" "$BACKUP_DIR/"
done

# 2) อัปเดตโค้ดเป็น v3.5.0 โดยรักษาข้อมูล DB จริง
git checkout -- data/
git fetch origin --tags
git checkout main
git pull --ff-only origin main || git reset --hard origin/main

# 3) คืนฐานข้อมูลจริงจาก Backup และกัน Git track ทับ
cp -a "$BACKUP_DIR/3pmock_v5.db" /opt/3pmock/data/3pmock_v5.db
rm -f /opt/3pmock/data/3pmock_v5.db-wal /opt/3pmock/data/3pmock_v5.db-shm
git update-index --skip-worktree data/3pmock_v5.db 2>/dev/null || true

# 4) Build & start 3pmock v3.5.0 (สร้าง Composite Indexes ใหม่ให้อัตโนมัติตอนบูต)
docker compose config --quiet
docker compose up -d --build 3pmock

# 5) อัปเดต Standalone 3PSTEM เป็น v3.5.0
cd /opt/3pstem
git fetch origin --tags
git checkout main
git pull --ff-only origin main
docker compose config --quiet
docker compose up -d --build 3pstem

# 6) ตรวจสอบ Health และ Version v3.5.0
curl -s http://127.0.0.1:3096/health && echo
curl -s https://stem.tpwork.site/health && echo
```


