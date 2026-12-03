from pathlib import Path
import sys
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cloud_clips import blink_time, cloud_clips, media_path, thumbnail_path


def blink_account():
    async def old_list(**kwargs):
        old_list.calls.append(kwargs)
        return [{"id": 1, "device_name": "Pen 1", "created_at": "2026-11-23T19:55:33+00:00", "media": "/api/v1/old/1.mp4"}]
    old_list.calls = []
    return SimpleNamespace(account_id=42, urls=SimpleNamespace(base_url="https://rest-u011.immedia-semi.com"),
                           get_videos_metadata=old_list)


def entry(number, when, camera="Outdoor 4 - E5A", media=None, **extra):
    return {"id": number, "device_name": camera, "created_at": when,
            "media": media if media is not None else f"https://rest-u011.immedia-semi.com/api/v4/accounts/42/media/{number}/video/contents?sig=a%2Bb",
            "thumbnail": f"https://rest-u011.immedia-semi.com/api/v4/accounts/42/media/{number}/thumbnail/contents", **extra}


class CloudClipTests(unittest.IsolatedAsyncioTestCase):
    async def test_asks_the_v4_list_follows_pages_and_returns_paths_newest_first(self):
        blink = blink_account()
        urls = []
        pages = {
            None: {"media": [entry(1, "2026-12-01T10:00:00+00:00"), entry(2, "2026-12-02T09:00:00+00:00")], "pagination_key": "k1"},
            "k1": {"media": [{"id": 3, "device_name": "Pen", "created_at": "2026-12-02T08:00:00+00:00", "media": None}], "pagination_key": "k2"},
            "k2": {"media": [entry(4, "2026-12-02T18:00:00+00:00"), entry(2, "2026-12-02T09:00:00+00:00"), entry(5, "2026-12-02T07:00:00+00:00", deleted=True)]},
        }

        async def post(account, url):
            urls.append(url)
            key = parse_qs(urlsplit(url).query).get("pagination_key", [None])[0]
            return pages[key]

        clips = await cloud_clips(blink, 1764633600, pages=5, post=post)
        self.assertEqual([c["id"] for c in clips], [4, 2, 1], "newest first, no duplicates, no deleted or video-less entries")
        self.assertEqual(clips[0]["media"], "/api/v4/accounts/42/media/4/video/contents?sig=a%2Bb")
        self.assertEqual(clips[0]["thumbnail"], "/api/v4/accounts/42/media/4/thumbnail/contents")
        self.assertTrue(urls[0].startswith("https://rest-u011.immedia-semi.com/api/v4/accounts/42/media?start_time="))
        self.assertIn("start_time=" + blink_time(1764633600).replace(":", "%3A").replace("+", "%2B"), urls[0])
        self.assertEqual(len(urls), 3)
        self.assertEqual(blink.get_videos_metadata.calls, [], "the old list is not asked when v4 answers")

    async def test_stops_after_the_requested_number_of_pages_with_clips(self):
        blink = blink_account()
        calls = []

        async def post(account, url):
            calls.append(url)
            return {"media": [entry(len(calls), f"2026-12-0{len(calls)}T10:00:00+00:00")], "pagination_key": f"k{len(calls)}"}

        clips = await cloud_clips(blink, 0, pages=2, post=post)
        self.assertEqual(len(calls), 2)
        self.assertEqual(len(clips), 2)

    async def test_falls_back_to_the_old_list_when_v4_gives_no_usable_answer(self):
        for answer in (None, {}, {"media": None}, "text"):
            blink = blink_account()

            async def post(account, url, answer=answer):
                return answer

            clips = await cloud_clips(blink, 0, post=post)
            self.assertEqual([c["id"] for c in clips], [1])
            self.assertEqual(len(blink.get_videos_metadata.calls), 1)

    async def test_a_failing_request_counts_as_no_answer(self):
        blink = blink_account()

        async def post(account, url):
            raise TimeoutError()

        self.assertEqual([c["id"] for c in await cloud_clips(blink, 0, post=post)], [1])

    def test_media_links_are_reduced_to_safe_paths_on_blink_itself(self):
        self.assertEqual(media_path("https://x.immedia-semi.com/api/v4/a/1/video/contents?s=1"), "/api/v4/a/1/video/contents?s=1")
        self.assertEqual(media_path("/api/v1/clips/123.mp4"), "/api/v1/clips/123.mp4")
        for bad in (None, "", "https://evil.test/x", "/api/../etc/passwd", "/api//x", "/other/path", "/api/x#frag", "/api/a b"):
            self.assertIsNone(media_path(bad), bad)

    def test_thumbnail_addresses_from_the_current_list_are_used_as_they_are(self):
        self.assertEqual(thumbnail_path("/api/v4/accounts/42/media/4/thumbnail/contents"), "/api/v4/accounts/42/media/4/thumbnail/contents")
        self.assertEqual(thumbnail_path("/api/v4/x/thumbnail?sig=1"), "/api/v4/x/thumbnail?sig=1")
        self.assertEqual(thumbnail_path("/api/v2/accounts/1/media/thumb/abc"), "/api/v2/accounts/1/media/thumb/abc.jpg", "old paths still get .jpg")
        self.assertEqual(thumbnail_path("/api/v2/accounts/1/media/thumb/abc.jpg"), "/api/v2/accounts/1/media/thumb/abc.jpg")
