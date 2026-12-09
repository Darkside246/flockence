# Poultry vision datasets and how Farm Vision gets better (2026-11-27)

The owner is arranging licences. Until a licence is confirmed in writing, a dataset is used only for internal,
non-commercial evaluation, never to train a model that is sold or served to farms.

## What Farm Vision does today

Each inspection sends the farm's pictures to a general vision model (Claude Haiku 5.5 through OpenRouter on
flockence.com), together with:
- a poultry checklist, in order: birds (spread, activity, posture, panting, huddling, lameness), feed, water, the
  house, then heat and cold judged against the flock's age and the recorded temperature
- the farm's own records: flock age, breed, live count, recent deaths, the latest daily check and sensor readings
- for camera inspections, the same camera's previous picture (30 minutes to 12 hours old), so a bird lying in
  exactly the same place and position in both pictures while others moved is flagged as possibly dead or down
  ("stillBirds")

The model also lists what was out of view, gives an approximate count of the birds it can see, and asks the farmer
when it is unsure. This is prompting, not training: it can be improved and measured, but it is not a trained poultry
detector.

## Datasets found

| Dataset | What it has | Licence (to confirm) | Best use for Flockence |
| --- | --- | --- | --- |
| [ChickenVerse](https://github.com/amirivojdan/ChickenVerse) ([Zenodo](https://zenodo.org/records/20672799)) | ChickenDet: 6,539 broiler images, 153,764 boxed birds; segmentation; ChickenAct behaviour clips from five farms | Zenodo record: CC BY-NC-SA 4.0 (non-commercial, share-alike). The SSRN paper page says all rights reserved. Already used for research reports in Farm Vision (docs/POULTRY_INTELLIGENCE.md). | Measuring bird-count accuracy; behaviour (eating, drinking, resting); training a counter only with a commercial licence. |
| [PIO](https://www.nature.com/articles/s41597-026-07114-5) | 1,487 images, more than 327,000 boxed broilers, commercial and prototype houses (Panama) | CC BY 4.0 (commercial use allowed with credit), per its metadata | The best candidate for a bird detector and counter that Flockence may ship. |
| [Chicks4FreeID](https://huggingface.co/datasets/dariakern/Chicks4FreeID) (Hugging Face) | 677 top-down pictures from 11 backyard coops, 1,270 animals (50 hens, 2 roosters, 2 ducks), each with its own mask, identity and visibility | CC BY 4.0 (checked on the dataset card, 28 Nov 2026) | Adds small-flock and layer scenes for the bird detector (hens and roosters as birds, ducks left out). Individual identities are not used. |
| [Dead chicken detector](https://universe.roboflow.com/ameer-ali-chandio-l3df5/dead-chicken-detector) (Roboflow) | 86 images, one class: dead bird | Not shown; check the Roboflow page | Small test set for dead-bird detection. |
| [AIdotyam/ML](https://github.com/AIdotyam/ML) | A dead-chicken detector trained on about 7,000 images built from Roboflow sets | Check the repository and the source sets | Reference for a dead-bird model; data source to trace. |
| [Broiler healthy/sick](https://universe.roboflow.com/technicalresearch/broiler-chicken-healthy-and-sick) (Roboflow) | Healthy and sick broiler boxes | Not shown | A weak proxy for "bird looks unwell"; test only. |
| [Birds' Eye View](https://arxiv.org/pdf/2205.00069) | Per-bird posture and eating/drinking at the feeder and drinkers | Not stated | Feeder and drinker behaviour, if the authors share the data. |
| [Laying-hen feeder and waterer set](https://doi.org/10.3390/agriculture15181963) | 700 images: hen, feeder and waterer boxes | Not stated | Feeder and drinker detection for layers. |

There is no large open dataset of dead broilers; the ones found are small. The farm's own pictures, labelled, will
matter most.

## Plan, in order

1. **Measure first (no training).** Build an evaluation set:
   - 50 to 100 of the farm's own saved pictures (good, problem, dark, crowded), each labelled by the owner:
     roughly how many birds are in view, any dead or down bird and where, feeders empty or not, drinkers working or
     leaking
   - plus PIO and ChickenVerse images for bird counts
   - Run it through the current model and the alternatives (Claude Haiku 5.5, Claude Sonnet 5.5, others on
     OpenRouter), and record count error, dead birds found and missed, false alarms and cost per inspection. Pick
     the cheapest model and prompt that are good enough, with numbers.
2. **Tune the prompt** against that set, keeping what improves the numbers.
3. **Only then, a trained detector**, if counting or dead-bird detection is still not good enough. It would be a small
   bird detector (for example a YOLO-family model) trained on PIO (CC BY 4.0) plus the farm's own labelled pictures,
   running on the VPS or the camera worker. It would count birds and find lying-still birds between pictures cheaply.
   The general model would keep describing the pen. ChickenVerse may be used for this only with a commercial licence.
4. **Keep a record:** each dataset's licence, version and where it is used, in this file.

## Bird-count test on ChickenVerse

`scripts/chickenverse-count-test.mjs` measures how well Farm Vision counts birds. It takes pictures from the
ChickenDet **Test** split (250 pictures, 12,620 boxed birds), sends each through the same model and pen-inspection
prompt the farm uses, and compares Vision's `birdCount.visible` with the number of birds the researchers boxed.

- It reads only what it needs from the official 4 GB `ChickenDet.zip` on Zenodo: the zip's index, the 10 MB Test
  annotations and the sampled pictures, all kept in `~/.cache/flockence-chickenverse` so a second run (for example
  with another model) downloads nothing. It downloads over 6 connections at once, because Zenodo is slow on one.
  Nothing is saved to the farm's history.
- The sample is repeatable (`--seed`) and spread over crowding levels (0, 1-10, 11-30, 31-60, 61-100, over 100 birds).
- Each picture is one paid vision call. It stops at `--max-cost-usd` (default $1.00). With Claude Haiku 5.5 on
  OpenRouter expect very roughly half a cent per picture.
- Results go to a new folder: `report.json` (overall, by crowding level, by the model's own confidence) and
  `pictures.csv` (one row per picture: boxed birds, Vision's count, its note on what limited the count, cost).

On the server, from the live release folder (so it uses the server's vision settings and key, read from the release's `.env`; use
`.env.production` or `.env.local` in the command instead if that is where the key is). The release must
include this script, so deploy first. The dry run lists and fetches the chosen pictures and makes no paid calls:

```sh
cd "$(systemctl show -p WorkingDirectory --value flockence)"
sudo -u flockence -H node --env-file=.env --experimental-strip-types scripts/chickenverse-count-test.mjs --pictures 5 --dry-run
sudo -u flockence -H node --env-file=.env --experimental-strip-types scripts/chickenverse-count-test.mjs --pictures 40 --max-cost-usd 1 --out /tmp/cv-count-1
```

To compare models, run again with `--model` (for example `--model anthropic/claude-sonnet-5.5`) and the same seed.
The figures to read: **median miss** (birds), **mean error %**, the share **within 10% / 20%**, and **bias**
(negative means Vision misses birds, usual in crowded pens). ChickenDet is from US broiler houses; the farm's own
pictures still need their own test.

ChickenVerse is CC BY-NC-SA 4.0. The owner approved this test while the commercial licence is arranged
(2026-11-27). The test only measures; it does not train anything.

## Licence status (checked 28 Nov 2026 on the Zenodo records)

| Dataset | Zenodo record | Licence on the record | May Flockence use it commercially? |
| --- | --- | --- | --- |
| Chicks4FreeID | doi:10.57967/hf/2345 (Hugging Face `dariakern/Chicks4FreeID`) | `cc-by-4.0` | Yes, with credit: "Chicks4FreeID, D. Kern et al., Towards Automated Chicken Monitoring, Animals 15(1):1 (2025), doi:10.57967/hf/2345, CC BY 4.0". |
| PIO | 10.5281/zenodo.16686320 | `cc-by-4.0` | Yes, with credit: "PIO: A Large-Scale Dataset for Broiler Chicken Detection under Real Poultry Farming Conditions, Scientific Data 13, 801 (2026), doi:10.5281/zenodo.16686320, CC BY 4.0". |
| ChickenVerse | 10.5281/zenodo.20672799 | `cc-by-nc-sa-4.0` | **Yes, with attribution.** The owner confirmed on 8 Dec 2026 that the authors gave permission for Flockence to use it, with attribution. The owner keeps the authors' message. Credit: "ChickenVerse: Dataset for Chicken Detection, Segmentation, and Behavior Recognition", A. Amirivojdan, A. Nasiri, C. Badgujar, S. Hawkins, Y. Zhao and H. Gan (2026), doi:10.5281/zenodo.20672799, used with the authors' permission. |

### Dead, sick and behaviour datasets (checked 8 Dec 2026)

| Dataset | What it really is | Licence found | May Flockence train on it? |
| --- | --- | --- | --- |
| [AIdotyam/ML](https://github.com/AIdotyam/ML) | Code and a MobileNetV2 *classifier* (a whole picture is dead or alive, no boxes) | Code: MIT. Its pictures come from the Roboflow set [hen-v2](https://universe.roboflow.com/v1-tgwsx/hen-v2-dh1mf/dataset/1) (6,292 train / 592 valid / 196 test) | Not yet. The hen-v2 licence decides it, and it is not checked. The model does not mark which bird, so it is a reference only. |
| [Dead chicken detector](https://universe.roboflow.com/ameer-ali-chandio-l3df5/dead-chicken-detector) | 86 pictures, boxes of dead birds | Not checked: Roboflow shows a bot check to automated visits. The owner can read the licence line on the page. | Not until the licence is read |
| [Broiler healthy/sick](https://universe.roboflow.com/technicalresearch/broiler-chicken-healthy-and-sick) | Healthy and sick broiler boxes | Not checked (same Roboflow bot check) | Not until the licence is read |
| [Laying-hen feeder and waterer set](https://doi.org/10.3390/agriculture15181963) (Italiya et al. 2025) | 700 pictures: hen, feeder and waterer boxes | Not published. The paper says the data is available from the authors on request. The paper itself is CC BY 4.0, which does not cover the data. | Only if the authors share it and say how it may be used |
| [Birds' Eye View](https://arxiv.org/abs/2205.00069) (Joo et al. 2022) | Posture and eating/drinking behaviour | Not published. The abstract says the in-house data "will be made public after the publication"; no link found. | Not available |
| [poultry chicken](https://universe.roboflow.com/loum/poultry-chicken-ssauy) (Roboflow, loum, version 1) | 2,112 pictures at 640×640, 18,219 boxes (train 1,602 / valid 265 / test 245). Classes Boiler-Chicken, chicks, poussin and Chicken, all birds. Median 3 birds a picture, at most 228 | **Public Domain** (the dataset's own README.dataset.txt, downloaded by the owner on 8 Dec 2026) | **Yes.** Trainer name `RFPOULTRY`. Mostly small groups, so it adds variety, not crowded pens; Roboflow sets often hold augmented copies, so PIO's own valid score stays the measure. |
| [Poultry Farm](https://universe.roboflow.com/project-1-kzztr/poultry-farm) (Roboflow, project-1-kzztr, version 2) | 1,360 pictures, 2,471 boxes of `machine` and `human`; no birds | CC BY 4.0 (its README.dataset.txt) | Not for the bird counter. Possibly later for "person or machine in the pen". |
| [chicken fecal](https://universe.roboflow.com/thesisai/chicken-fecal-eaafl) (Roboflow, thesisai, version 1) | Droppings | Not yet downloaded or read | Not for the bird counter; would sit beside the AI4D droppings data. |

The safest source for dead and sick birds is still the farm's own pictures, labelled with the farmer's one-tap answers
on each marked bird.

### Repositories the owner collected (checked 8 Dec 2026)

The licence was read from each repository's own LICENSE file and from GitHub. A repository with no licence gives no
right to copy its code or data: read it for ideas only.

| Repository | What it is | Licence | Use for Flockence |
| --- | --- | --- | --- |
| ezinne359/AI4D-Poultry-Dataset | Code and an Android app for sorting dropping (faecal) photos from 34 Tanzanian farms into healthy, coccidiosis, Newcastle and salmonella | Code: none. **Data: CC BY 4.0** on Zenodo [10.5281/zenodo.4628934](https://doi.org/10.5281/zenodo.4628934), "Machine Learning Dataset for Poultry Diseases Diagnostics": about 11 GB of photos in 4 classes, plus segmentation and YOLO box files | The data may be used with credit. A possible "photo of the droppings" check on WhatsApp: "these look abnormal, call your vet", never a diagnosis. Not for camera counting. |
| amirivojdan/ChickenVerse (zip) | Notebooks, figures and statistics only; the pictures are on Zenodo | CC BY-NC-SA 4.0, with the authors' permission (see the licence table) | Train with `--dataset CHICKENVERSE=coco:… --chickenverse-commercial-licence`, crediting the authors |
| amrhkm/POULTRY-POSE-DEEPLABCUT | Thesis: body keypoints (centre, head, tail, legs) with DeepLabCut; data on a university OneDrive | None | Ideas only: posture keypoints could tell a bird lying on its side from one sitting. Data only with the author's permission. |
| oualidrouabah/poultry-disease-detection(-app) | Flutter app with a DenseNet TFLite model for dropping photos | None (empty LICENSE file; GitHub: no assertion) | Ideas only. Its model and app are not used, and its APK is never installed. The CC BY 4.0 Zenodo set above is the usable data. |
| Smart_Poultry | Full-stack farm management app (React, Express, Prisma) | None found | Ideas only, for comparing features; no code copied |

## Bird-count test on PIO

`scripts/pio-count-test.mjs` runs the same test as the ChickenVerse one, on PIO, and writes the same report, so the two can be compared. The report adds a split by commercial and prototype house.

- **The archive:** PIO comes as a single 1.5 GB RAR (`data.rar`) laid out the YOLO way, with `data/images/<split>/<name>.jpg` and `data/labels/<split>/<name>.txt`, one line per boxed bird.
- **Download and cache:** it is downloaded once, in 16 MB pieces over several connections (resumable), and kept in `~/.cache/flockence-pio`.
- **Splits:** a held-out split (test or val) is used when the archive has one; otherwise every labelled picture is used.
- **bsdtar:** reading RAR needs bsdtar. On the VPS run `sudo apt install libarchive-tools` once.
- **Disk space:** about 3 GB is needed while the archive is put together.

```sh
cd "$(systemctl show -p WorkingDirectory --value flockence)"
sudo -u flockence -H node --env-file=.env --experimental-strip-types scripts/pio-count-test.mjs --pictures 5 --dry-run
sudo -u flockence -H node --env-file=.env --experimental-strip-types scripts/pio-count-test.mjs --pictures 40 --max-cost-usd 1 --out /tmp/pio-count-1
```

The dry run downloads and checks the pictures and makes no paid calls. Each picture in a real run is one paid vision call, and the run stops at `--max-cost-usd`.

## Where the bird detector comes from

There is no ready-made chicken counter that Flockence may simply download and sell with. One is made in four steps:

1. **Start from a general detector that is free for commercial use.** RT-DETRv2 and RF-DETR (sizes Nano to Large) are both Apache 2.0. ChickenVerse's own authors used a ChickenDet-trained RT-DETRv2 to find birds for ChickenAct, so it is known to work on broilers.
2. **Teach it chickens:**
   - with PIO (CC BY 4.0, allowed now)
   - with the farm's own labelled pictures from Farm Vision → Accuracy
   - with ChickenVerse (the authors gave permission with attribution, 8 Dec 2026)
3. **Train on a rented graphics card** for a few hours, then copy the resulting weights file to the detector machine (`DETECTOR_WEIGHTS`).
4. **Measure before switching on:**
   - run the PIO test split
   - compare against the farm's labelled checks in Farm Vision → Accuracy
   - only then turn on `VISION_DETECTOR`

**Model licence:** `services/detector` and `scripts/train-bird-detector.py` use RF-DETR (`rfdetr` 1.12.1, Apache 2.0) since 28 Nov 2026. That replaced ultralytics YOLO, which is AGPL-3.0. Install plain `rfdetr`, never `rfdetr[plus]`; the XL, 2XL and smallest sizes carry Roboflow's platform licence.

**Training run, step by step** (on a rented graphics card; a few hours for PIO):

1. **Rent a machine** with an NVIDIA card of 16 GB or more and Python 3.10 or later.
2. **Get the code and packages:**
   ```sh
   git clone https://github.com/Darkside246/flockence.git
   pip install -r flockence/services/detector/requirements.txt
   ```
3. **Download and unpack PIO** (`data.rar`, 1.5 GB) from Zenodo 10.5281/zenodo.16686320:
   ```sh
   sudo apt install libarchive-tools
   bsdtar -xf data.rar -C /data/pio
   ```
4. **Train on PIO:**
   ```sh
   python3 flockence/scripts/train-bird-detector.py --out runs/birds --dataset PIO=yolo:/data/pio/data --epochs 60
   ```
   Add `--dataset CHICKENVERSE=coco:<instances_Train.json>:<images/Train> --chickenverse-commercial-licence` (permission given with attribution, 8 Dec 2026; credit the authors as in the licence table).

   To add Chicks4FreeID, download only its `full-dataset` files (about 22 GB) on the training machine. Do not `git clone` the repository, which holds every configuration:
   ```sh
   huggingface-cli download dariakern/Chicks4FreeID --repo-type dataset --include "full-dataset/*" --local-dir /data/chicks4freeid
   ```
   Then add `--dataset CHICKS4FREEID=parquet:/data/chicks4freeid/full-dataset` to the training command.
5. **Read `runs/birds/report.json`** for the count error on the held-out pictures.
6. **Copy the weights** (`runs/birds/train/checkpoint_best_total.pth`) to the detector machine and set `DETECTOR_WEIGHTS` there.

## Not done yet

- No dataset has been downloaded into Flockence's production systems, and no model has been trained.
- The PIO test has not been run on the VPS yet. A local dry run stopped because the PC's disk was full, so it was not verified end to end; the file pairing and counting are unit-tested on PIO's real layout.
- The licences above are as listed on their pages and are not legal advice.
- The new checklist, earlier-picture comparison and still-bird flag have not yet been measured on real farm pictures.

## Cut-offs measured on held-back pictures (9 December 2026)

| Model | Best cut-off | Miss at best | At 0.25 |
|---|---|---|---|
| Birds (combined) | 0.40 | 5.5% PIO, 3.8% ChickenVerse | 10.9%, 7.3% (double guesses) |
| Panting (open beaks) | 0.40 | 3.1%, 95% of pictures exactly right | 4.0% |
| Eggs | 0.35 to 0.40 | 1.4%, 95% exactly right | 2.4% |

All on public pictures. Check on the farm's own pictures before relying on any of them.

## Droppings check (trained 9 December 2026)

`scripts/train-droppings-classifier.py` trains a picture classifier (MobileNetV3-Large, torchvision, BSD) on the AI4D
droppings photos (CC BY 4.0, credit Machuve et al.): four classes (healthy, coccidiosis, Newcastle, salmonella),
split the same way every run, with the smaller classes weighted up. Its report counts above all how many abnormal
pictures it called normal. In Flockence it would only ever say "looks normal" or "looks abnormal, show your vet",
never name a disease. Photos from one farm visit can look alike, so held-back scores may read higher than real use;
it needs the farm's own droppings photos to confirm before use.

**Result (model `droppings-2026-12-09`, 10 rounds, 3 minutes on the GPU; all six AI4D files matched Zenodo's md5).**
On 682 held-back photos: 97.7% right overall (healthy 97.6%, coccidiosis 99.5%, Newcastle 97.4%, salmonella 96.1%).
The mistake that matters: **4 of 476 abnormal photos called normal** (all salmonella); 5 of 206 healthy photos called
abnormal. Newcastle has only 377 photos, so its figure is the least certain. The photos come from 34 Tanzanian farms
and one farm visit's photos look alike, so real use will score lower: check on the farm's own droppings photos first.
