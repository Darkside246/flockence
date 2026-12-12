# Training the bird counter (2026-11-30)

This guide takes the bird counter from "built, switched off" to counting the farm's birds. It covers:

- drawing boxes on the farm's own pictures
- training on a rented DigitalOcean graphics card
- reading the result
- running the counter on the VPS and switching it on

Read [POULTRY_VISION_DATASETS.md](POULTRY_VISION_DATASETS.md) for the datasets and their licences, and the
"Bird counter" section of [CAMERA_VISION.md](CAMERA_VISION.md) for how the counter fits into a Farm Vision check.

**What it costs** (estimates, not yet measured; record the real figures after the first run):

| Part | Your time | Machine time | Cost |
| --- | --- | --- | --- |
| First run, PIO only (steps 3 to 7) | about 1 hour, mostly waiting | 3 to 5 hours of droplet | about $2.50 to $4 |
| Boxing farm pictures (steps 1 and 2) | 2 to 4 minutes a picture once pre-labelled; 100 pictures is 3 to 7 hours | — | Roboflow free tier; check whether pre-labelling uses credits |
| Second run, PIO and farm pictures | about 1 hour | 3 to 5 hours | about $2.50 to $4 |
| Running the counter on the VPS (step 8) | about 1 hour, once | runs on the VPS | nothing extra |

Budget **$10 to $15** in DigitalOcean charges for both runs plus a spare, as long as the droplet is destroyed straight
after each run. Crowded broiler pictures take longest to box, so start with a PIO-only run, measure it against the
Accuracy labels, and box farm pictures only if the counts are off.

## Why the Accuracy labels are not enough on their own

Farm Vision → Accuracy saves **how many** birds were in each picture (`label_birds` in the CSV download). A detector
learns from **where** each bird is: one box around every bird. Ten thousand counts can't teach it that, so the farm's
pictures need boxes before they can be used for training.

The Accuracy counts are still useful. After training they are the test: the CSV puts the farmer's count
(`label_birds`) next to the counter's (`counter_birds`) for every labelled check.

Training works without the farm's pictures too: PIO alone (1,487 pictures, about 327,000 boxed broilers) gives a
working counter. The farm's own boxed pictures make it count better in the farm's own pens, light and camera angles,
so this guide includes them. Steps 1 and 2 can be skipped for a first PIO-only run.

## Step 1. Take the farm's pictures off the VPS

Aim for **150 to 300 pictures**, mixed: every camera, day and night, crowded and sparse, feeding time, wet or dark
corners. More variety matters more than more pictures.

On the VPS, as `flockadmin`, from the live release folder. Replace `Your farm name` with the farm's name as it appears
in Flockence:

```sh
cd "$(systemctl show -p WorkingDirectory --value flockence)"
DB=$(sudo grep -E '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//')
STORE=$(sudo grep -E '^VISION_STORAGE_DIR=' .env | cut -d= -f2- | tr -d '"'); STORE=${STORE:-/var/lib/flockence/vision}
psql "$DB" -At -c "SELECT m.\"storageKey\" FROM \"VisionMedia\" m JOIN \"Farm\" f ON f.id = m.\"farmId\"
  WHERE f.name = 'Your farm name' AND m.\"mimeType\" IN ('image/jpeg','image/png')
  ORDER BY random() LIMIT 300" > /tmp/farm-pictures.txt
wc -l /tmp/farm-pictures.txt
sudo tar -czf /tmp/farm-pictures.tgz -C "$STORE" -T /tmp/farm-pictures.txt
sudo chown flockadmin /tmp/farm-pictures.tgz
```

The query picks only this farm's pictures; storage holds every farm's. Then copy `/tmp/farm-pictures.tgz` to your
computer (a few tens of MB) and unpack it. Delete both `/tmp` files on the VPS when done.

These are farm pictures: keep them off shared drives and public links.

## Step 2. Draw a box around every bird

**Recommended: Roboflow.** The farm already has a Roboflow account (the workflow in
[PR #90](https://github.com/Darkside246/flockence/pull/90)), and Roboflow can draw a first set of boxes for you to
correct.

1. **Check the project will be private.** Since September 2026 Roboflow's free tier keeps projects private unless you
   publish them on Universe. A workspace still on the old "Public" plan publishes everything. Check the plan under
   the workspace's settings **before uploading**.
2. **New project:** Object Detection, one class named `bird`.
3. **Upload** the unpacked pictures.
4. **Pre-label** with Label Assist (or Auto Label) using the farm's chicken model. Then go through **every** picture
   and fix it:
   - add missed birds, including birds that are partly hidden
   - delete boxes on feeders, drinkers, shadows and people
   - draw each box tight around the bird's body
   A wrong box teaches the model a wrong bird, so a careful hour is worth more than a fast one.
5. **Label only birds.** The trainer treats every box as a bird.
6. **Generate a version:**
   - put every picture in Train (Rebalance to 100% train, 0% valid, 0% test). The trainer holds back its own 15%.
   - no augmentations
7. **Export as COCO JSON** and download the zip. It holds a `train/` folder containing the pictures and
   `_annotations.coco.json`.

**Without Roboflow:** [Label Studio](https://labelstud.io) (Apache 2.0) does the same on your own computer, with no
pre-labelling. Export as COCO.

## Step 3. Rent the graphics card (DigitalOcean GPU Droplet)

Prices from [digitalocean.com/pricing/gpu-droplets](https://www.digitalocean.com/pricing/gpu-droplets), checked
30 November 2026:

| Plan | GPU memory | vCPUs / RAM | Disk | Price | Use it for |
| --- | --- | --- | --- | --- | --- |
| **NVIDIA RTX 4000 Ada** | 20 GB | 8 / 32 GiB | 500 GiB | **$0.76/hour** | **This job.** RF-DETR Medium on PIO and the farm's pictures. |
| NVIDIA RTX 6000 Ada or L40S | 48 GB | 8 / 64 GiB | 500 GiB | $1.57/hour | RF-DETR Large, or `--resolution` above about 800 for very small birds. |
| H100, H200, MI300X, MI325X | 80 to 256 GB | 20 to 24 / 164 to 240 GiB | 720 GiB + 5 TiB | $2.59 to $4.47/hour | Not needed. Far bigger than this model. |

**Billing:**
- DigitalOcean bills by the second, with a 5-minute minimum.
- **A powered-off droplet is still billed.** Only destroying it stops the charge (step 7).

**Create it:**
1. In the DigitalOcean control panel, create a GPU Droplet.
2. Choose the RTX 4000 Ada plan and the **AI/ML-ready** image, which comes with the NVIDIA driver and CUDA.
3. Pick any region that offers the plan.
4. Add your SSH key.

If GPU plans are not offered on the account, ask DigitalOcean support to enable them.

Once it starts, connect with `ssh root@<droplet address>` and check the card is seen:

```sh
nvidia-smi
```

## Step 4. Set up the machine and fetch the data

On the droplet:

```sh
apt update && apt install -y python3-venv python3.12-dev libarchive-tools tmux unzip
git clone https://github.com/Darkside246/flockence.git
python3 -m venv ~/venv && . ~/venv/bin/activate
pip install -r flockence/services/detector/requirements.txt
pip install "rfdetr[train]==$(python -c 'import importlib.metadata as m; print(m.version("rfdetr"))')"
```

- `rfdetr[train]` adds RF-DETR's training tools (PyTorch Lightning, COCO scoring, the box matcher). These are all
  open-source with permissive licences. It is not `rfdetr[plus]`, which is never installed.
- `python3.12-dev` is needed because the GPU kernels are compiled on first use, and that needs `Python.h`. Found on
  the first real run, 8 Dec 2026.

**PIO** (CC BY 4.0, 1.5 GB). Download `data.rar` from the Zenodo record
[10.5281/zenodo.16686320](https://doi.org/10.5281/zenodo.16686320); check the file name on the record page:

```sh
mkdir -p /data/pio && cd /data/pio
wget -O data.rar "https://zenodo.org/records/16686320/files/data.rar?download=1"
mkdir data && cd data && bsdtar -xf ../data.rar && cd ..
ls /data/pio/data/data    # the archive holds data/images/{train,val} and data/labels/{train,val}
cd ~
```

**The farm's boxed pictures** (from step 2). Run this from your computer:

```sh
scp farm-roboflow-coco.zip root@<droplet address>:/data/
```

Then unpack it on the droplet:

```sh
mkdir -p /data/farm && unzip /data/farm-roboflow-coco.zip -d /data/farm
ls /data/farm/train | head    # pictures and _annotations.coco.json
```

**Chicks4FreeID** (CC BY 4.0, backyard coops, about 22 GB) can be added once
[PR #89](https://github.com/Darkside246/flockence/pull/89) is merged. Its download steps are in
POULTRY_VISION_DATASETS.md on that branch. It is optional: it adds small-flock scenes that PIO doesn't have.

## Step 5. Train

Run it inside `tmux`, so a dropped connection doesn't stop it:

```sh
tmux new -s train
. ~/venv/bin/activate
python3 flockence/scripts/train-bird-detector.py --out runs/birds \
  --dataset PIO=yolo:/data/pio/data/data \
  --dataset FARM=coco:/data/farm/train/_annotations.coco.json:/data/farm/train \
  --size medium --epochs 60 --max-birds 1200
```

- **Why `--max-birds 1200`:** in PIO, 391 of the 1,487 pictures have more than 300 boxed birds, and the busiest
  has 1,151. RF-DETR's published weights find at most 300 objects per picture. So the script widens their query
  tables to the number asked for, repeating the published ones with a little noise, and starts from that file
  (`<out>/start-weights.pth`). Without this, loading the published weights fails with a size mismatch.
- **Try a short run first:** copy about 40 training and 15 validation pictures (with their label files) into a small
  `images/` + `labels/` folder, and run it with `--epochs 1`. On 8 Dec 2026 this found all three set-up problems
  above in a few minutes. The whole run, up to `report.json`, took about 4 minutes.

- **No farm pictures yet?** Leave out the `FARM` line.
- **Getting disconnected:** detach with `Ctrl-b d`, and come back later with `tmux attach -t train`.
- **Time:** expect roughly **2 to 4 hours** for PIO plus a few hundred farm pictures on the RTX 4000 Ada (an estimate;
  not yet timed). That is about $2 to $3 of card time.
- **Watching it:** `nvidia-smi` in another window shows the card working.

The trainer first prints how many pictures each dataset gave. Check the FARM numbers match what you labelled.

**If it stops with "out of memory":**
- run it again with a new `--out` and `--size small`, or
- rent the 48 GB plan

## Step 6. Read the result

At the end, the trainer writes `runs/birds/report.json` and prints it. It measures the counter on pictures it never
trained on:

- **meanMissPercent:** the average count error. Under 10% is good for a crowded house; under 5% is very good.
- **within10Percent:** the share of pictures counted within 10%.
- **bias:** negative means it misses birds (usual in crowded pens), positive means it double-counts.

The `valid` figures mix PIO and farm pictures. The real test is the farm's own Accuracy labels, after step 8.

## Step 7. Copy the weights, then destroy the droplet

The trained model is one file, `runs/birds/train/checkpoint_best_total.pth` (a few hundred MB). Copy it and the
report straight to the VPS, from the droplet:

```sh
scp runs/birds/train/checkpoint_best_total.pth runs/birds/report.json flockadmin@<VPS address>:/tmp/
```

Keep a copy on your computer or in the farm's backups too: rebuilding it means paying for training again.

Then, in the DigitalOcean control panel, **Destroy** the droplet. Powering it off keeps the charge running.

## Step 8. Run the counter on the VPS and switch it on

The VPS has no graphics card. RF-DETR Medium runs on its processor, more slowly. Each check allows 12 seconds per
counter call, and step 8.4 measures whether the VPS keeps within that.

**8.1 Install it once,** as `flockadmin`. The CPU-only PyTorch is much smaller than the default:

```sh
sudo mkdir -p /opt/flockence-detector /var/lib/flockence/detector
sudo cp -r "$(systemctl show -p WorkingDirectory --value flockence)/services/detector" /opt/flockence-detector/app
sudo python3 -m venv /opt/flockence-detector/venv
sudo /opt/flockence-detector/venv/bin/pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
sudo /opt/flockence-detector/venv/bin/pip install -r /opt/flockence-detector/app/requirements.txt
sudo mv /tmp/checkpoint_best_total.pth /var/lib/flockence/detector/birds.pth
sudo mv /tmp/report.json /var/lib/flockence/detector/report.json
sudo chown -R flockence:flockence /opt/flockence-detector /var/lib/flockence/detector
openssl rand -hex 32    # the DETECTOR_TOKEN; keep it out of chat and the repo
```

**8.2 Run it as a service.** Create `/etc/systemd/system/flockence-detector.service`:

```ini
[Unit]
Description=Flockence bird counter
After=network.target

[Service]
User=flockence
Group=flockence
Environment=DETECTOR_WEIGHTS=/var/lib/flockence/detector/birds.pth
EnvironmentFile=/etc/flockence-detector.env
ExecStart=/opt/flockence-detector/venv/bin/uvicorn app:app --app-dir /opt/flockence-detector/app --host 127.0.0.1 --port 8090
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Then put the token in `/etc/flockence-detector.env` and start the service:

```sh
echo 'DETECTOR_TOKEN=<the token>' | sudo tee /etc/flockence-detector.env >/dev/null
sudo chmod 600 /etc/flockence-detector.env
sudo systemctl daemon-reload && sudo systemctl enable --now flockence-detector
curl -s http://127.0.0.1:8090/health    # expect {"ok":true,"weights":true}
```

**8.3 Point Flockence at it.** Add these to the release's `.env`:

```
VISION_DETECTOR=on
DETECTOR_URL=http://127.0.0.1:8090
DETECTOR_TOKEN=<the same token>
```

Then restart `flockence.service`. If `ROBOFLOW_*` settings from PR #90 are there, they can stay: the farm's own
counter takes over whenever `DETECTOR_URL` is set.

**8.4 Switch it on and measure:**
1. Switch it on for the farm: Cameras → Vision → Bird counter.
2. Run a few checks from Farm Vision. Each result is marked "Counted by the bird counter".
3. Watch the time each count takes:
   ```sh
   journalctl -u flockence-detector --no-pager -n 50
   ```
   The counter's answer also carries `ms`. If counts take more than about 8 seconds, retrain with `--size small`
   (faster, slightly less accurate), or run the counter on a machine with a graphics card and set `DETECTOR_URL` to
   it over HTTPS.
4. After a week of checks, label some in Farm Vision → Accuracy and download the CSV. Compare `counter_birds` with
   `label_birds`. That is the farm's real count error.

**To switch it off:** remove `VISION_DETECTOR=on` (or switch the farm off in Settings) and restart. Checks go on as
before, with the model's own count.

## Until then: the farm's Roboflow workflow

[PR #90](https://github.com/Darkside246/flockence/pull/90), not merged yet, lets Flockence count with the farm's existing
Roboflow workflow in the meantime. The trade-offs:

- pictures go to Roboflow's servers
- each picture counts against the farm's Roboflow usage

Once the farm's own counter is running (step 8), it takes over.

## Licences

| Part | Licence | Condition |
| --- | --- | --- |
| RF-DETR | Apache 2.0 | Nano to Large sizes only; install plain `rfdetr`, never `rfdetr[plus]`. |
| PIO | CC BY 4.0 | Credit (in `report.json`). |
| Farm pictures | The farm's own | — |
| Chicks4FreeID | CC BY 4.0 | Credit, once PR #89 is merged. |
| ChickenVerse | CC BY-NC-SA 4.0 | Not for training until the authors give written commercial permission. |

## Not verified

- No training run has been done; the times and costs above are estimates. The first run should record the real
  ones here.
- The picture-export query and the service unit were written from the schema and code, not run on the VPS.
- Roboflow's export layout and plan rules are as documented by Roboflow on 30 November 2026.
- DigitalOcean prices change; check the pricing page before renting.
