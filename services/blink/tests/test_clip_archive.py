import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from clip_archive import ClipArchive, transfer_url


async def no_v4(blink, url):
    return None


class ArchiveTests(unittest.IsolatedAsyncioTestCase):
    async def test_copies_only_opted_in_clips_once_and_enforces_retention(self):
        now = datetime.now(timezone.utc)
        item = {"device_name": "Pen 1", "created_at": now.isoformat(), "id": 123, "media": "/api/v1/clips/123"}

        async def listing(**kwargs):
            return [
                {**item, "id": 234, "device_name": "Pen 2"},
                {**item, "id": 345, "media": "https://example.com/api/345"},
                {**item, "id": 456, "created_at": (now - timedelta(days=9)).isoformat()},
                item,
            ]

        async def content():
            yield b"\x00\x00\x00\x0cftypmp42"

        fetched = []

        @asynccontextmanager
        async def stream(url, headers):
            fetched.append(url)
            yield SimpleNamespace(status_code=200, headers={}, aiter_content=content)

        blink = SimpleNamespace(account_id=1, urls=SimpleNamespace(base_url="https://rest.immedia-semi.com"),
                                auth=SimpleNamespace(header={}), get_videos_metadata=listing)
        with TemporaryDirectory() as directory:
            archive = ClipArchive(Path(directory), {"Pen 1"}, days=8)
            transport = SimpleNamespace(stream_clip=stream)
            archive.post = no_v4  # Blink's v4 list unavailable: the old list is used
            await archive.sync(blink, transport)
            await archive.sync(blink, transport)
            self.assertEqual(fetched, ["https://rest.immedia-semi.com/api/v1/clips/123"])
            rows = archive.rows()
            self.assertEqual([row["camera"] for row in rows], ["Pen 1"])
            self.assertEqual(archive.path(rows[0]["id"]).read_bytes(), b"\x00\x00\x00\x0cftypmp42")
            archive.prune(now + timedelta(days=10))
            self.assertEqual(archive.rows(), [])
            self.assertEqual(list(Path(directory).iterdir()), [])

    async def test_keeps_only_the_newest_clips_and_each_new_one_pushes_out_the_oldest(self):
        now = datetime.now(timezone.utc)
        listed = []

        def clip(number, minutes_ago, camera="Pen 1"):
            return {"device_name": camera, "created_at": (now - timedelta(minutes=minutes_ago)).isoformat(),
                    "id": number, "media": f"/api/v1/clips/{number}"}

        async def listing(**kwargs):
            return list(listed)

        async def content():
            yield b"\x00\x00\x00\x0cftypmp42"

        fetched = []

        @asynccontextmanager
        async def stream(url, headers):
            fetched.append(url.rsplit("/", 1)[1])
            yield SimpleNamespace(status_code=200, headers={}, aiter_content=content)

        blink = SimpleNamespace(account_id=1, urls=SimpleNamespace(base_url="https://rest.immedia-semi.com"),
                                auth=SimpleNamespace(header={}), get_videos_metadata=listing)
        with TemporaryDirectory() as directory:
            archive = ClipArchive(Path(directory), {"Pen 1"}, days=8, keep=3)
            transport = SimpleNamespace(stream_clip=stream)
            archive.post = no_v4  # Blink's v4 list unavailable: the old list is used
            # Five clips, plus newer ones from a camera that is not archived: only the newest three of Pen 1 are copied.
            listed[:] = [clip(1, 50), clip(2, 40), clip(3, 30), clip(4, 20), clip(5, 10), clip(90, 1, "Pen 2"), clip(91, 2, "Pen 2")]
            await archive.sync(blink, transport)
            self.assertEqual(sorted(fetched), ["3", "4", "5"])
            self.assertEqual(len(archive.rows()), 3)
            # Nothing new: nothing fetched, and the older clips are not fetched just to be deleted again.
            fetched.clear()
            await archive.sync(blink, transport)
            self.assertEqual(fetched, [])
            # A new clip arrives: it is copied and the oldest kept clip (3) is deleted.
            listed.append(clip(6, 0))
            await archive.sync(blink, transport)
            self.assertEqual(fetched, ["6"])
            times = [row["createdAt"] for row in archive.rows()]
            self.assertEqual(len(times), 3)
            self.assertEqual(times, sorted(times, reverse=True))
            self.assertEqual(len(list(Path(directory).glob("*.mp4"))), 3, "the oldest clip's file is gone too")
            self.assertEqual(len(list(Path(directory).glob("*.json"))), 3)

    def test_clip_origins_and_paths_are_restricted(self):
        with self.assertRaises(ValueError):
            transfer_url("https://example.com", "/api/v1/clips/123")
        with self.assertRaises(ValueError):
            transfer_url("https://rest.immedia-semi.com", "/api/../abc")
        with self.assertRaises(ValueError):
            transfer_url("https://rest.immedia-semi.com:81", "/api/v1/clips/123")
