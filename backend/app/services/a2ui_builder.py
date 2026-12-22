"""
Google A2UI v0.9 Surface Builder for Gen UI Best Practice.

Builds protocol-compliant A2UI v0.9 server-to-client messages
(`createSurface`, `updateComponents`, `updateDataModel`) for all backend tools:

1. **Built-in Basic Catalog Surfaces (`mode="basic"`)**
   Composed purely from Google A2UI's official built-in Basic Catalog primitives:
   `Card`, `Column`, `Row`, `List`, `Text`, `Image`, `Icon`, `Button`, `Tabs`,
   `Divider`, `ChoicePicker`, and `TextField`.
   No custom React card component is needed for these tools:
   - `fetch_website_info`
   - `analyze_document`
   - `request_sensitive_action` (HITL approval with live bi-directional update)
   - `schedule_meeting` (meeting picker with ChoicePicker + live booking update)
   - `get_weather_data`
   - `search_jobs`
   - `search_news`
   - `search_doctors`
   - `search_medicines`
   - `search_agri_products`
   - `convert_currency` (with live bi-directional currency reversal)
   - `search_flights`
   - `search_hotels`

2. **Hybrid Catalog Surfaces (`mode="hybrid"`)**
   Wraps genuinely specialized third-party visual widgets (Recharts analytics,
   MapLibre maps, Excalidraw planning board, Prism code studio, KaTeX math,
   YouTube player, computer vision inspector, Silo MinIO browser, HRIS/POS/
   Telemetry dashboards, Product comparison matrix) inside standard A2UI v0.9
   surfaces registered in `genui://a2ui-hybrid-catalog`.
"""

from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional, Tuple

BASIC_CATALOG_ID = "https://a2ui.org/specification/v0_9/basic_catalog.json"
HYBRID_CATALOG_ID = "genui://a2ui-hybrid-catalog"

DEFAULT_THEME: Dict[str, Any] = {
    "primaryColor": "#2563eb",
    "font": "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
}

# Mapping from backend tool name -> specialized custom A2UI catalog component
HYBRID_WIDGET_MAP: Dict[str, str] = {
    "get_sales_analytics": "SalesDashboardWidget",
    "generate_planning_board": "PlanningBoardWidget",
    "search_product_catalog": "ProductCatalogWidget",
    "calculate_route_distance": "RouteDistanceWidget",
    "generate_code_snippet": "CodeStudioWidget",
    "search_youtube_videos": "YouTubeVideoWidget",
    "analyze_image": "ImageAnalysisWidget",
    "search_places_map": "GoogleMapWidget",
    "solve_math_problem": "MathSolverWidget",
    "explore_silo_storage": "SiloStorageWidget",
    "manage_silo_storage": "SiloStorageWidget",
    "query_hris_attendance": "HrisAttendanceWidget",
    "evaluate_employee_attendance": "HrisAttendanceWidget",
    "query_inventory_pos": "InventoryPosWidget",
    "manage_inventory_pos": "InventoryPosWidget",
    "query_employee_productivity": "ProductivityTelemetryWidget",
    "employee_productivity_telemetry": "ProductivityTelemetryWidget",
}


class _SurfaceBuilder:
    """Helper to compose flat, ID-referenced A2UI v0.9 component trees cleanly."""

    def __init__(self, surface_id: str, catalog_id: str = BASIC_CATALOG_ID):
        self.surface_id = surface_id
        self.catalog_id = catalog_id
        self.components: List[Dict[str, Any]] = []
        self.data_model: Dict[str, Any] = {}
        self.used_types: List[str] = []

    def add(self, comp_id: str, comp_type: str, **props: Any) -> str:
        if comp_type not in self.used_types:
            self.used_types.append(comp_type)
        entry: Dict[str, Any] = {"id": comp_id, "component": comp_type}
        for k, v in props.items():
            if v is not None:
                entry[k] = v
        self.components.append(entry)
        return comp_id

    def button(
        self,
        btn_id: str,
        label: str,
        action_name: str,
        context: Optional[Dict[str, Any]] = None,
        variant: str = "default",
    ) -> str:
        label_id = f"{btn_id}_label"
        self.add(label_id, "Text", text=label, variant="caption")
        event_def: Dict[str, Any] = {"name": action_name}
        if context:
            event_def["context"] = context
        return self.add(
            btn_id,
            "Button",
            child=label_id,
            variant=variant,
            action={"event": event_def},
        )

    def header(
        self,
        prefix: str,
        icon_name: str,
        title: str,
        subtitle: Optional[str] = None,
        badge: Optional[str] = None,
    ) -> str:
        icon_id = self.add(f"{prefix}_icon", "Icon", name=icon_name)
        title_id = self.add(f"{prefix}_title", "Text", text=title, variant="h3")
        text_children = [title_id]
        if subtitle:
            text_children.append(
                self.add(f"{prefix}_sub", "Text", text=subtitle, variant="caption")
            )
        col_id = self.add(
            f"{prefix}_text_col",
            "Column",
            children=text_children,
            align="start",
        )
        left_row_id = self.add(
            f"{prefix}_left",
            "Row",
            children=[icon_id, col_id],
            align="center",
            justify="start",
        )
        if badge:
            badge_id = self.add(f"{prefix}_badge", "Text", text=badge, variant="caption")
            return self.add(
                f"{prefix}_row",
                "Row",
                children=[left_row_id, badge_id],
                justify="spaceBetween",
                align="center",
            )
        return left_row_id

    def build_messages(self) -> List[Dict[str, Any]]:
        msgs: List[Dict[str, Any]] = [
            {
                "version": "v0.9",
                "createSurface": {
                    "surfaceId": self.surface_id,
                    "catalogId": self.catalog_id,
                    "theme": DEFAULT_THEME,
                },
            },
            {
                "version": "v0.9",
                "updateComponents": {
                    "surfaceId": self.surface_id,
                    "components": self.components,
                },
            },
        ]
        if self.data_model:
            msgs.append(
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": self.surface_id,
                        "path": "/",
                        "value": self.data_model,
                    },
                }
            )
        return msgs


def _new_surface_id(tool_name: str) -> str:
    return f"a2ui_{tool_name}_{uuid.uuid4().hex[:8]}"


def _safe_str(value: Any, fallback: str = "") -> str:
    if value is None:
        return fallback
    return str(value)


def _fmt_currency(amount: Any, currency: str = "BDT") -> str:
    try:
        num = float(amount)
        if currency.upper() == "BDT":
            return f"৳{num:,.0f}" if num >= 100 else f"৳{num:,.2f}"
        return f"${num:,.2f}"
    except Exception:
        return f"{amount} {currency}"


# ---------------------------------------------------------------------------
# Pure Built-in A2UI Basic Catalog Builders (13 Tools)
# ---------------------------------------------------------------------------

def _build_websites_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    websites = data.get("websites") or []
    hdr = b.header(
        "hdr",
        "search",
        f"Web Resources: {_safe_str(data.get('query'), 'Recommended Sites')}",
        "Verified documentation & links rendered with A2UI Basic Catalog",
        f"{len(websites)} sites",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for idx, site in enumerate(websites):
        p = f"site_{idx}"
        title = _safe_str(site.get("title"), site.get("domain", "Website"))
        desc = _safe_str(site.get("description"))
        domain = _safe_str(site.get("domain"))
        category = _safe_str(site.get("category"), "Web")
        url = _safe_str(site.get("url"))
        note = _safe_str(site.get("relevance_note"))
        favicon = _safe_str(site.get("favicon_url"))

        title_row_children: List[str] = []
        if favicon:
            title_row_children.append(
                b.add(
                    f"{p}_fav",
                    "Image",
                    url=favicon,
                    description=domain,
                    variant="icon",
                    fit="contain",
                )
            )
        title_row_children.append(
            b.add(f"{p}_title", "Text", text=title, variant="h4")
        )
        t_row = b.add(f"{p}_trow", "Row", children=title_row_children, align="center")
        meta = b.add(
            f"{p}_meta",
            "Text",
            text=f"{domain}  •  {category}",
            variant="caption",
        )
        body = b.add(f"{p}_desc", "Text", text=desc, variant="body")
        children = [t_row, meta, body]
        if note:
            children.append(
                b.add(f"{p}_note", "Text", text=f"Why relevant: {note}", variant="caption")
            )
        if url:
            open_btn = b.button(
                f"{p}_open",
                "Open Site",
                "open_url",
                context={"url": url},
                variant="primary",
            )
            copy_btn = b.button(
                f"{p}_copy",
                "Copy Link",
                "copy_text",
                context={"text": url},
                variant="default",
            )
            children.append(
                b.add(f"{p}_actions", "Row", children=[open_btn, copy_btn], align="center")
            )
        item_col = b.add(f"{p}_col", "Column", children=children, align="stretch")
        item_ids.append(b.add(f"{p}_card", "Card", child=item_col))

    lst = b.add("site_list", "List", children=item_ids, direction="vertical")
    root_col = b.add("root_col", "Column", children=[hdr, div, lst], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_document_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    filename = _safe_str(data.get("filename"), "Document")
    file_type = _safe_str(data.get("file_type"), "Document")
    word_count = data.get("word_count", 0)
    page_count = data.get("page_count", 1)
    size_kb = data.get("file_size_kb", 0)

    hdr = b.header(
        "hdr",
        "folder",
        filename,
        f"{word_count:,} words • ~{page_count} pages • {size_kb} KB",
        file_type,
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    summary_text = b.add(
        "sum_txt", "Text", text=_safe_str(data.get("summary")), variant="body"
    )
    takeaway_ids = [
        b.add(f"tk_{i}", "Text", text=f"• {tk}", variant="body")
        for i, tk in enumerate(data.get("key_takeaways") or [])
    ]
    topics = ", ".join(data.get("topics") or [])
    summary_children = [
        b.add("sum_h", "Text", text="Executive Summary", variant="h4"),
        summary_text,
    ]
    if takeaway_ids:
        summary_children.append(
            b.add("tk_h", "Text", text="Key Takeaways", variant="h4")
        )
        summary_children.append(
            b.add("tk_list", "List", children=takeaway_ids, direction="vertical")
        )
    if topics:
        summary_children.append(
            b.add("topics", "Text", text=f"Topics: {topics}", variant="caption")
        )
    tab_summary = b.add("tab_summary", "Column", children=summary_children, align="stretch")

    preview = _safe_str(data.get("preview_text"), "No preview available.")
    tab_preview = b.add(
        "tab_preview",
        "Text",
        text=preview,
        variant="body",
    )

    tabs = b.add(
        "doc_tabs",
        "Tabs",
        tabs=[
            {"title": "Summary & Takeaways", "child": tab_summary},
            {"title": "Extracted Preview", "child": tab_preview},
        ],
    )

    action_children: List[str] = [
        b.button(
            "copy_sum",
            "Copy Summary",
            "copy_text",
            context={"text": _safe_str(data.get("summary"))},
            variant="default",
        )
    ]
    if data.get("download_url"):
        dl_url = _safe_str(data.get("download_url"))
        action_children.append(
            b.button(
                "ask_deep",
                "Ask Follow-up Analysis",
                "trigger_query",
                context={"query": f"Summarize key risks and action items from {filename}"},
                variant="primary",
            )
        )
        action_children.append(
            b.add("dl_meta", "Text", text=f"Stored: {dl_url}", variant="caption")
        )
    actions = b.add("actions", "Row", children=action_children, align="center")

    root_col = b.add("root_col", "Column", children=[hdr, div, tabs, actions], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_hitl_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    action_id = _safe_str(data.get("action_id"), f"act-{uuid.uuid4().hex[:8]}")
    risk = _safe_str(data.get("risk_level"), "HIGH")
    title = _safe_str(data.get("title"), "Authorization Required")
    desc = _safe_str(data.get("description"))
    status = _safe_str(data.get("status"), "pending_approval")

    b.data_model = {
        "actionId": action_id,
        "statusLabel": f"Status: {status.replace('_', ' ').title()}",
        "decisionSummary": f"Requested by {_safe_str(data.get('requested_by'), 'Autonomous Agent')}",
        "reviewNote": "",
    }

    hdr = b.header(
        "hdr",
        "lock",
        title,
        f"Action ID: {action_id} • Risk Level: {risk}",
        {"path": "/statusLabel"},
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")
    desc_txt = b.add("desc", "Text", text=desc, variant="body")

    impact_ids: List[str] = []
    for i, imp in enumerate(data.get("impacts") or []):
        p = f"imp_{i}"
        ititle = b.add(
            f"{p}_t",
            "Text",
            text=f"{_safe_str(imp.get('action'), 'update').upper()} • {_safe_str(imp.get('resource_type'))}: {_safe_str(imp.get('resource_name'))}",
            variant="h5",
        )
        transition = f"{_safe_str(imp.get('current_state'), 'Current')}  →  {_safe_str(imp.get('proposed_state'), 'Proposed')}"
        istate = b.add(f"{p}_s", "Text", text=transition, variant="caption")
        icol = b.add(f"{p}_col", "Column", children=[ititle, istate], align="start")
        impact_ids.append(b.add(f"{p}_card", "Card", child=icol))

    children: List[str] = [hdr, div, desc_txt]
    if impact_ids:
        children.append(b.add("imp_h", "Text", text="Impacted Resources", variant="h4"))
        children.append(b.add("imp_list", "List", children=impact_ids, direction="vertical"))

    note_field = b.add(
        "review_note",
        "TextField",
        label="Reviewer Note (optional)",
        value={"path": "/reviewNote"},
        variant="shortText",
    )
    children.append(note_field)

    status_note = b.add(
        "decision_summary",
        "Text",
        text={"path": "/decisionSummary"},
        variant="caption",
    )
    children.append(status_note)

    approve_btn = b.button(
        "approve_btn",
        "Approve & Execute",
        "approve_action",
        context={
            "action_id": {"path": "/actionId"},
            "note": {"path": "/reviewNote"},
        },
        variant="primary",
    )
    reject_btn = b.button(
        "reject_btn",
        "Reject Action",
        "reject_action",
        context={
            "action_id": {"path": "/actionId"},
            "note": {"path": "/reviewNote"},
        },
        variant="default",
    )
    btn_row = b.add(
        "btn_row", "Row", children=[approve_btn, reject_btn], align="center", justify="start"
    )
    children.append(btn_row)

    root_col = b.add("root_col", "Column", children=children, align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_meeting_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    slots = data.get("available_slots") or []
    default_slot = next((s["id"] for s in slots if s.get("is_recommended")), None)
    if not default_slot and slots:
        default_slot = slots[0].get("id", "slot-1")

    options = [
        {
            "label": (
                f"{_safe_str(s.get('date'))} • {_safe_str(s.get('start_time'))}–{_safe_str(s.get('end_time'))}"
                + (f" ({s.get('badge')})" if s.get("badge") else "")
            ),
            "value": _safe_str(s.get("id"), f"slot-{i}"),
        }
        for i, s in enumerate(slots)
    ]

    b.data_model = {
        "meetingId": _safe_str(data.get("meeting_id"), "mtg-1"),
        "title": _safe_str(data.get("title"), "Team Sync"),
        "selectedSlot": [default_slot] if default_slot else [],
        "agendaNote": _safe_str(data.get("reason")),
        "statusLabel": f"Status: {_safe_str(data.get('status'), 'pending').title()}",
        "confirmationText": f"Timezone: {_safe_str(data.get('timezone'), 'UTC')}",
        "meetUrl": _safe_str(data.get("google_meet_url"), "https://meet.google.com"),
    }

    hdr = b.header(
        "hdr",
        "calendarToday",
        _safe_str(data.get("title"), "Schedule Meeting"),
        f"{data.get('duration_minutes', 30)} min • {_safe_str(data.get('timezone'), 'UTC')}",
        {"path": "/statusLabel"},
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    children: List[str] = [hdr, div]

    participants = data.get("participants") or []
    if participants:
        p_ids: List[str] = []
        for i, person in enumerate(participants):
            p_row_items: List[str] = []
            if person.get("avatar"):
                p_row_items.append(
                    b.add(
                        f"pt_{i}_img",
                        "Image",
                        url=_safe_str(person.get("avatar")),
                        description=_safe_str(person.get("name")),
                        variant="avatar",
                        fit="cover",
                    )
                )
            p_info = b.add(
                f"pt_{i}_col",
                "Column",
                children=[
                    b.add(f"pt_{i}_name", "Text", text=_safe_str(person.get("name")), variant="h5"),
                    b.add(f"pt_{i}_role", "Text", text=_safe_str(person.get("role")), variant="caption"),
                ],
                align="start",
            )
            p_row_items.append(p_info)
            p_ids.append(b.add(f"pt_{i}_row", "Row", children=p_row_items, align="center"))
        children.append(b.add("pt_row", "Row", children=p_ids, justify="start", align="center"))

    picker = b.add(
        "slot_picker",
        "ChoicePicker",
        label="Choose a Time Slot",
        variant="mutuallyExclusive",
        displayStyle="chips",
        options=options,
        value={"path": "/selectedSlot"},
    )
    children.append(picker)

    agenda_field = b.add(
        "agenda_field",
        "TextField",
        label="Agenda / Notes",
        value={"path": "/agendaNote"},
        variant="shortText",
    )
    children.append(agenda_field)

    conf_txt = b.add("conf_txt", "Text", text={"path": "/confirmationText"}, variant="caption")
    children.append(conf_txt)

    confirm_btn = b.button(
        "confirm_btn",
        "Confirm Booking",
        "confirm_meeting",
        context={
            "meeting_id": {"path": "/meetingId"},
            "title": {"path": "/title"},
            "selected_slot": {"path": "/selectedSlot"},
            "agenda": {"path": "/agendaNote"},
            "meet_url": {"path": "/meetUrl"},
        },
        variant="primary",
    )
    decline_btn = b.button(
        "decline_btn",
        "Decline",
        "decline_meeting",
        context={"meeting_id": {"path": "/meetingId"}, "title": {"path": "/title"}},
        variant="default",
    )
    children.append(b.add("btn_row", "Row", children=[confirm_btn, decline_btn], align="center"))

    root_col = b.add("root_col", "Column", children=children, align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_weather_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    city = _safe_str(data.get("city"), "City")
    country = _safe_str(data.get("country"))
    temp_c = data.get("temp_c", "--")
    temp_f = data.get("temp_f", "--")
    condition = _safe_str(data.get("condition"), "Clear")

    hdr = b.header(
        "hdr",
        "info",
        f"{city}, {country}" if country else city,
        condition,
        f"{temp_c}°C / {temp_f}°F",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    summary = b.add("w_sum", "Text", text=_safe_str(data.get("summary")), variant="body")
    metrics_row = b.add(
        "w_metrics",
        "Row",
        justify="spaceBetween",
        align="center",
        children=[
            b.add("m_feel", "Text", text=f"Feels like {data.get('feels_like_c', '--')}°C", variant="caption"),
            b.add("m_hum", "Text", text=f"Humidity {data.get('humidity', '--')}%", variant="caption"),
            b.add("m_wind", "Text", text=f"Wind {data.get('wind_speed_kmh', '--')} km/h", variant="caption"),
            b.add("m_aqi", "Text", text=_safe_str(data.get("air_quality_label"), "AQI"), variant="caption"),
        ],
    )
    tab_now = b.add("tab_now", "Column", children=[summary, metrics_row], align="stretch")

    f_ids: List[str] = []
    for i, day in enumerate(data.get("forecast") or []):
        f_ids.append(
            b.add(
                f"fc_{i}",
                "Row",
                justify="spaceBetween",
                align="center",
                children=[
                    b.add(f"fc_{i}_d", "Text", text=f"{day.get('day')} ({day.get('date')})", variant="h5"),
                    b.add(f"fc_{i}_c", "Text", text=_safe_str(day.get("condition")), variant="caption"),
                    b.add(
                        f"fc_{i}_t",
                        "Text",
                        text=f"{day.get('high_temp_c')}° / {day.get('low_temp_c')}°C • {day.get('precipitation_prob')}% rain",
                        variant="caption",
                    ),
                ],
            )
        )
    tab_fc = b.add("tab_fc", "List", children=f_ids, direction="vertical")

    tabs = b.add(
        "w_tabs",
        "Tabs",
        tabs=[
            {"title": "Current Conditions", "child": tab_now},
            {"title": "5-Day Forecast", "child": tab_fc},
        ],
    )

    actions = b.add(
        "w_actions",
        "Row",
        align="center",
        children=[
            b.button(
                "w_refresh",
                "Refresh Weather",
                "trigger_query",
                context={"query": f"What is the weather in {city}?"},
                variant="default",
            ),
            b.button(
                "w_travel",
                f"Hotels in {city}",
                "trigger_query",
                context={"query": f"Find hotels in {city}"},
                variant="primary",
            ),
        ],
    )
    root_col = b.add("root_col", "Column", children=[hdr, div, tabs, actions], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_jobs_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    jobs = data.get("jobs") or []
    hdr = b.header(
        "hdr",
        "person",
        f"Job Openings: {_safe_str(data.get('query'), 'Tech Roles')}",
        f"{_safe_str(data.get('location'), 'Global')} • {_safe_str(data.get('featured_platform'), 'BDJobs & LinkedIn')}",
        f"{len(jobs)} roles",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for i, job in enumerate(jobs):
        p = f"job_{i}"
        j_head = b.add(
            f"{p}_h",
            "Row",
            justify="spaceBetween",
            align="center",
            children=[
                b.add(f"{p}_t", "Text", text=_safe_str(job.get("title")), variant="h4"),
                b.add(f"{p}_match", "Text", text=f"{job.get('match_score', 90)}% Match", variant="caption"),
            ],
        )
        j_meta = b.add(
            f"{p}_m",
            "Text",
            text=f"{_safe_str(job.get('company'))} • {_safe_str(job.get('location'))} • {_safe_str(job.get('work_type'))} • {_safe_str(job.get('salary_range'))}",
            variant="caption",
        )
        j_desc = b.add(f"{p}_d", "Text", text=_safe_str(job.get("description")), variant="body")
        tags = " • ".join((job.get("tags") or [])[:5])
        children = [j_head, j_meta, j_desc]
        if tags:
            children.append(b.add(f"{p}_tags", "Text", text=tags, variant="caption"))
        btn_children: List[str] = []
        if job.get("apply_url"):
            btn_children.append(
                b.button(
                    f"{p}_apply",
                    f"Apply on {_safe_str(job.get('platform'), 'Site')}",
                    "open_url",
                    context={"url": _safe_str(job.get("apply_url"))},
                    variant="primary",
                )
            )
        btn_children.append(
            b.button(
                f"{p}_prep",
                "Prep Interview",
                "trigger_query",
                context={"query": f"Interview preparation tips for {job.get('title')} at {job.get('company')}"},
                variant="default",
            )
        )
        children.append(b.add(f"{p}_btns", "Row", children=btn_children, align="center"))
        item_ids.append(
            b.add(
                f"{p}_card",
                "Card",
                child=b.add(f"{p}_col", "Column", children=children, align="stretch"),
            )
        )

    lst = b.add("job_list", "List", children=item_ids, direction="vertical")
    root_col = b.add("root_col", "Column", children=[hdr, div, lst], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_news_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    articles: List[Dict[str, Any]] = []
    if data.get("featured_article"):
        articles.append(data["featured_article"])
    articles.extend(data.get("articles") or [])

    hdr = b.header(
        "hdr",
        "notifications",
        f"Latest News: {_safe_str(data.get('category'), 'Headlines')}",
        f"Updated {_safe_str(data.get('last_updated'), 'Just now')}",
        f"{len(articles)} stories",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for i, art in enumerate(articles[:6]):
        p = f"art_{i}"
        c_children: List[str] = []
        if i == 0 and art.get("image_url"):
            c_children.append(
                b.add(
                    f"{p}_img",
                    "Image",
                    url=_safe_str(art.get("image_url")),
                    description=_safe_str(art.get("title")),
                    variant="header",
                    fit="cover",
                )
            )
        c_children.append(b.add(f"{p}_title", "Text", text=_safe_str(art.get("title")), variant="h4"))
        c_children.append(
            b.add(
                f"{p}_meta",
                "Text",
                text=f"{_safe_str(art.get('source_name'))} • {_safe_str(art.get('published_at'))} • {art.get('read_time_minutes', 3)} min read",
                variant="caption",
            )
        )
        c_children.append(b.add(f"{p}_sum", "Text", text=_safe_str(art.get("summary")), variant="body"))
        btn_row_children: List[str] = []
        if art.get("source_url"):
            btn_row_children.append(
                b.button(
                    f"{p}_read",
                    "Read Source",
                    "open_url",
                    context={"url": _safe_str(art.get("source_url"))},
                    variant="primary" if i == 0 else "default",
                )
            )
        btn_row_children.append(
            b.button(
                f"{p}_deep",
                "Analyze Story",
                "trigger_query",
                context={"query": f"Deep dive analysis on: {art.get('title')}"},
                variant="default",
            )
        )
        c_children.append(b.add(f"{p}_btns", "Row", children=btn_row_children, align="center"))
        item_ids.append(
            b.add(
                f"{p}_card",
                "Card",
                child=b.add(f"{p}_col", "Column", children=c_children, align="stretch"),
            )
        )

    lst = b.add("news_list", "List", children=item_ids, direction="vertical")
    children = [hdr, div]
    if data.get("breaking_alert"):
        children.append(
            b.add("breaking", "Text", text=f"Breaking: {data['breaking_alert']}", variant="h5")
        )
    children.append(lst)
    root_col = b.add("root_col", "Column", children=children, align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_doctors_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    doctors = data.get("doctors") or []
    hdr = b.header(
        "hdr",
        "person",
        f"Doctor Directory: {_safe_str(data.get('specialty'), 'Specialists')}",
        _safe_str(data.get("location"), "Dhaka"),
        f"{len(doctors)} doctors",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for i, doc in enumerate(doctors):
        p = f"doc_{i}"
        chambers = doc.get("chambers") or []
        chamber_str = (
            f"{chambers[0].get('hospital_name')} ({chambers[0].get('visiting_days')}, {chambers[0].get('visiting_hours')})"
            if chambers
            else "Consultation available"
        )
        row_items: List[str] = []
        if doc.get("avatar_url"):
            row_items.append(
                b.add(
                    f"{p}_av",
                    "Image",
                    url=_safe_str(doc.get("avatar_url")),
                    description=_safe_str(doc.get("name")),
                    variant="avatar",
                    fit="cover",
                )
            )
        row_items.append(
            b.add(
                f"{p}_hdr",
                "Column",
                align="start",
                children=[
                    b.add(f"{p}_n", "Text", text=_safe_str(doc.get("name")), variant="h4"),
                    b.add(
                        f"{p}_deg",
                        "Text",
                        text=f"{_safe_str(doc.get('degrees'))} • {_safe_str(doc.get('specialty'))}",
                        variant="caption",
                    ),
                ],
            )
        )
        top = b.add(f"{p}_top", "Row", children=row_items, align="center")
        meta = b.add(
            f"{p}_meta",
            "Text",
            text=f"{doc.get('experience_years', 0)} yrs exp • ★ {doc.get('rating', 4.8)} ({doc.get('review_count', 0)}) • Fee {_fmt_currency(doc.get('consultation_fee_bdt', 0), 'BDT')}",
            variant="caption",
        )
        ch = b.add(f"{p}_ch", "Text", text=f"Chamber: {chamber_str}", variant="body")
        btn = b.button(
            f"{p}_book",
            f"Book Slot ({_safe_str(doc.get('appointment_slot'), 'Today')})",
            "trigger_query",
            context={"query": f"Schedule meeting appointment with {doc.get('name')}"},
            variant="primary",
        )
        item_ids.append(
            b.add(
                f"{p}_card",
                "Card",
                child=b.add(f"{p}_col", "Column", children=[top, meta, ch, btn], align="stretch"),
            )
        )

    lst = b.add("doc_list", "List", children=item_ids, direction="vertical")
    root_col = b.add("root_col", "Column", children=[hdr, div, lst], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_medicines_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    med = data.get("primary_medicine") or {}
    alts = med.get("alternatives") or []

    hdr = b.header(
        "hdr",
        "favorite",
        f"{_safe_str(med.get('brand_name'), 'Medicine')} ({_safe_str(med.get('strength'))})",
        f"Generic: {_safe_str(med.get('generic_name'))} • {_safe_str(med.get('manufacturer'))}",
        f"{_fmt_currency(med.get('unit_price_bdt', 0), 'BDT')}/unit",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    tab_info = b.add(
        "tab_info",
        "Column",
        align="stretch",
        children=[
            b.add("ind", "Text", text=f"Indications: {', '.join(med.get('indications') or [])}", variant="body"),
            b.add("dos", "Text", text=f"Dosage Guide: {_safe_str(med.get('dosage_guide'))}", variant="body"),
            b.add("saf", "Text", text=f"Safety Advice: {_safe_str(med.get('safety_advice'))}", variant="caption"),
        ],
    )

    alt_ids: List[str] = []
    for i, alt in enumerate(alts[:6]):
        alt_ids.append(
            b.add(
                f"alt_{i}",
                "Row",
                justify="spaceBetween",
                align="center",
                children=[
                    b.add(
                        f"alt_{i}_n",
                        "Text",
                        text=f"{_safe_str(alt.get('brand_name'))} ({_safe_str(alt.get('strength'))}) — {_safe_str(alt.get('manufacturer'))}",
                        variant="body",
                    ),
                    b.add(
                        f"alt_{i}_p",
                        "Text",
                        text=_fmt_currency(alt.get("price_bdt", 0), "BDT"),
                        variant="h5",
                    ),
                ],
            )
        )
    tab_alts = b.add("tab_alts", "List", children=alt_ids, direction="vertical")

    tabs = b.add(
        "med_tabs",
        "Tabs",
        tabs=[
            {"title": "Usage & Safety", "child": tab_info},
            {"title": f"Generic Alternatives ({len(alts)})", "child": tab_alts},
        ],
    )
    disc = b.add(
        "disc",
        "Text",
        text=_safe_str(data.get("disclaimer"), "Always consult a licensed physician."),
        variant="caption",
    )
    root_col = b.add("root_col", "Column", children=[hdr, div, tabs, disc], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _resolve_agri_image_url(prod: Dict[str, Any]) -> str:
    """Resolve an agricultural product to a verified local /images/agri/ asset."""
    raw_url = _safe_str(prod.get("image_url"))
    if raw_url.startswith("/images/agri/"):
        return raw_url
    name = _safe_str(prod.get("name")).lower()
    if "flora" in name:
        return "/images/agri/flora.jpg"
    if "mix" in name:
        return "/images/agri/acmix.jpg"
    if "acamite" in name:
        return "/images/agri/acamite.jpg"
    if "bonemil" in name or "bone" in name:
        return "/images/agri/bonemil.jpg"
    if "trico" in name:
        return "/images/agri/trico.jpg"
    if "bioferti" in name:
        return "/images/agri/bioferti.jpg"
    if "aimcozim" in name:
        return "/images/agri/aimcozim.jpg"
    if "mustard" in name or "seed" in name or "dhan" in name or "hybrid" in name:
        return "/images/agri/mustard.jpg"
    return "/images/agri/flora.jpg"


def _build_agri_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    products = data.get("products") or []
    hdr = b.header(
        "hdr",
        "star",
        f"Agri Solutions: {_safe_str(data.get('category'), 'Crop Care')}",
        _safe_str(data.get("seasonal_advice")),
        f"{len(products)} items",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for i, prod in enumerate(products):
        p = f"agri_{i}"
        img_url = _resolve_agri_image_url(prod)
        img_id = b.add(
            f"{p}_img",
            "Image",
            url=img_url,
            description=_safe_str(prod.get("name"), "ACI Agri Product"),
            variant="smallFeature",
            fit="contain",
        )
        info_children: List[str] = [
            b.add(
                f"{p}_row",
                "Row",
                justify="spaceBetween",
                align="center",
                children=[
                    b.add(f"{p}_n", "Text", text=_safe_str(prod.get("name")), variant="h4"),
                    b.add(
                        f"{p}_p",
                        "Text",
                        text=f"{_fmt_currency(prod.get('price_bdt', 0), 'BDT')} / {_safe_str(prod.get('pack_size'))}",
                        variant="h5",
                    ),
                ],
            ),
            b.add(
                f"{p}_m",
                "Text",
                text=f"{_safe_str(prod.get('manufacturer'))} • Crops: {', '.join(prod.get('target_crops') or [])}",
                variant="caption",
            ),
            b.add(
                f"{p}_rate",
                "Text",
                text=f"Application rate: {_safe_str(prod.get('application_rate'))}",
                variant="body",
            ),
        ]
        if prod.get("ecom_link"):
            info_children.append(
                b.button(
                    f"{p}_link",
                    "View Product Details",
                    "open_url",
                    context={"url": _safe_str(prod.get("ecom_link"))},
                    variant="primary",
                )
            )
        info_col = b.add(f"{p}_info_col", "Column", children=info_children, align="stretch")
        content_row = b.add(
            f"{p}_content_row",
            "Row",
            children=[img_id, info_col],
            align="center",
            justify="start",
        )
        item_ids.append(
            b.add(
                f"{p}_card",
                "Card",
                child=content_row,
            )
        )
    lst = b.add("agri_list", "List", children=item_ids, direction="vertical")
    root_col = b.add("root_col", "Column", children=[hdr, div, lst], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_currency_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    conv = data.get("conversion") or {}
    frm = _safe_str(conv.get("from_currency"), "USD")
    to = _safe_str(conv.get("to_currency"), "BDT")
    from_amt = float(conv.get("from_amount", 100))
    to_amt = float(conv.get("to_amount", 0))
    rate = float(conv.get("rate", 1))
    inv_rate = float(conv.get("inverse_rate", 1))

    b.data_model = {
        "fromCurrency": frm,
        "toCurrency": to,
        "fromAmount": from_amt,
        "toAmount": to_amt,
        "rate": rate,
        "inverseRate": inv_rate,
        "headline": f"{from_amt:,.2f} {frm}  =  {to_amt:,.2f} {to}",
        "rateLine": f"1 {frm} = {rate:,.4f} {to}   •   1 {to} = {inv_rate:,.4f} {frm}",
    }

    hdr = b.header(
        "hdr",
        "payment",
        "Currency Converter",
        f"Updated {_safe_str(conv.get('last_updated'), 'Just now')}",
        f"{frm} / {to}",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")
    headline = b.add("conv_head", "Text", text={"path": "/headline"}, variant="h2")
    rate_line = b.add("conv_rate", "Text", text={"path": "/rateLine"}, variant="caption")
    hist = b.add("conv_hist", "Text", text=_safe_str(data.get("historical_note")), variant="body")

    rate_ids = [
        b.add(
            f"pr_{i}",
            "Row",
            justify="spaceBetween",
            align="center",
            children=[
                b.add(f"pr_{i}_c", "Text", text=f"{r.get('flag_emoji', '')} {r.get('code')} — {r.get('name')}", variant="body"),
                b.add(f"pr_{i}_v", "Text", text=f"{r.get('rate_from_usd', 1):,.2f} / USD ({r.get('change_24h', 0):+.2f}%)", variant="caption"),
            ],
        )
        for i, r in enumerate((data.get("popular_rates") or [])[:6])
    ]
    rate_list = b.add("rate_list", "List", children=rate_ids, direction="vertical")

    swap_btn = b.button(
        "swap_btn",
        "Swap Currencies",
        "reverse_currency",
        context={
            "from_currency": {"path": "/fromCurrency"},
            "to_currency": {"path": "/toCurrency"},
            "from_amount": {"path": "/fromAmount"},
            "rate": {"path": "/rate"},
            "inverse_rate": {"path": "/inverseRate"},
        },
        variant="primary",
    )
    actions = b.add("c_actions", "Row", children=[swap_btn], align="center")

    root_col = b.add(
        "root_col",
        "Column",
        children=[hdr, div, headline, rate_line, hist, actions, b.add("d2", "Divider", axis="horizontal"), rate_list],
        align="stretch",
    )
    b.add("root", "Card", child=root_col)
    return b


def _build_flights_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    flights = data.get("flights") or []
    origin = _safe_str(data.get("origin"), "Origin")
    dest = _safe_str(data.get("destination"), "Destination")
    hdr = b.header(
        "hdr",
        "arrowForward",
        f"Flights: {origin} ({data.get('origin_code', '')}) → {dest} ({data.get('destination_code', '')})",
        f"{_safe_str(data.get('departure_date'))} • {data.get('passengers', 1)} passenger • {_safe_str(data.get('cabin_class'), 'Economy')}",
        f"{len(flights)} options",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for i, fl in enumerate(flights[:5]):
        p = f"fl_{i}"
        out = fl.get("outbound") or {}
        price_str = (
            _fmt_currency(fl.get("price_bdt"), "BDT")
            if fl.get("price_bdt")
            else _fmt_currency(fl.get("price"), _safe_str(fl.get("currency"), "USD"))
        )
        stops_label = "Non-stop" if out.get("stops", 0) == 0 else f"{out.get('stops')} stop"
        item_ids.append(
            b.add(
                f"{p}_card",
                "Card",
                child=b.add(
                    f"{p}_col",
                    "Column",
                    align="stretch",
                    children=[
                        b.add(
                            f"{p}_top",
                            "Row",
                            justify="spaceBetween",
                            align="center",
                            children=[
                                b.add(f"{p}_air", "Text", text=f"{_safe_str(out.get('airline'))} • {_safe_str(out.get('flight_number'))}", variant="h4"),
                                b.add(f"{p}_pr", "Text", text=price_str, variant="h4"),
                            ],
                        ),
                        b.add(
                            f"{p}_route",
                            "Text",
                            text=f"{out.get('departure_code')} {out.get('departure_time')}  →  {out.get('arrival_code')} {out.get('arrival_time')}  ({out.get('duration')} • {stops_label})",
                            variant="body",
                        ),
                        b.add(
                            f"{p}_meta",
                            "Text",
                            text=f"Baggage: {fl.get('baggage', 'Included')} • {'Refundable' if fl.get('refundable') else 'Non-refundable'}",
                            variant="caption",
                        ),
                        b.button(
                            f"{p}_sel",
                            "Check Hotels at Destination",
                            "trigger_query",
                            context={"query": f"Find hotels in {dest}"},
                            variant="primary" if i == 0 else "default",
                        ),
                    ],
                ),
            )
        )
    lst = b.add("fl_list", "List", children=item_ids, direction="vertical")
    root_col = b.add("root_col", "Column", children=[hdr, div, lst], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


def _build_hotels_surface(surface_id: str, data: Dict[str, Any]) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
    if data.get("is_clarification_needed"):
        hdr = b.header(
            "hdr",
            "home",
            _safe_str(data.get("clarification_title"), "Where would you like to stay?"),
            _safe_str(data.get("clarification_message")),
        )
        div = b.add("hdr_div", "Divider", axis="horizontal")
        btns = [
            b.button(
                f"dest_{i}",
                f"{d.get('flag', '')} {d.get('name')} ({d.get('country')})",
                "trigger_query",
                context={"query": f"Find hotels in {d.get('name')}"},
                variant="default",
            )
            for i, d in enumerate((data.get("suggested_destinations") or [])[:6])
        ]
        dest_list = b.add("dest_list", "List", children=btns, direction="vertical")
        root_col = b.add("root_col", "Column", children=[hdr, div, dest_list], align="stretch")
        b.add("root", "Card", child=root_col)
        return b

    hotels = data.get("hotels") or []
    hdr = b.header(
        "hdr",
        "home",
        f"Hotels in {_safe_str(data.get('location'), 'Destination')}",
        f"{_safe_str(data.get('check_in'))} → {_safe_str(data.get('check_out'))} • {data.get('guests', 2)} guests",
        f"{len(hotels)} stays",
    )
    div = b.add("hdr_div", "Divider", axis="horizontal")

    item_ids: List[str] = []
    for i, hotel in enumerate(hotels[:5]):
        p = f"ht_{i}"
        c_children: List[str] = []
        if i == 0 and hotel.get("image_url"):
            c_children.append(
                b.add(
                    f"{p}_img",
                    "Image",
                    url=_safe_str(hotel.get("image_url")),
                    description=_safe_str(hotel.get("name")),
                    variant="header",
                    fit="cover",
                )
            )
        c_children.append(
            b.add(
                f"{p}_top",
                "Row",
                justify="spaceBetween",
                align="center",
                children=[
                    b.add(f"{p}_n", "Text", text=_safe_str(hotel.get("name")), variant="h4"),
                    b.add(f"{p}_pr", "Text", text=f"{_fmt_currency(hotel.get('price_per_night_bdt', 0), 'BDT')}/night", variant="h4"),
                ],
            )
        )
        c_children.append(
            b.add(
                f"{p}_meta",
                "Text",
                text=f"{hotel.get('star_rating', 5)}-Star • ★ {hotel.get('rating', 4.8)} ({hotel.get('review_count', 0)}) • {_safe_str(hotel.get('location_area'))}",
                variant="caption",
            )
        )
        amenities = " • ".join((hotel.get("amenities") or [])[:5])
        if amenities:
            c_children.append(b.add(f"{p}_am", "Text", text=amenities, variant="body"))
        c_children.append(
            b.button(
                f"{p}_book",
                "View & Book Stay",
                "open_url",
                context={"url": _safe_str(hotel.get("booking_url"), "https://www.booking.com")},
                variant="primary" if i == 0 else "default",
            )
        )
        item_ids.append(
            b.add(
                f"{p}_card",
                "Card",
                child=b.add(f"{p}_col", "Column", children=c_children, align="stretch"),
            )
        )

    lst = b.add("ht_list", "List", children=item_ids, direction="vertical")
    root_col = b.add("root_col", "Column", children=[hdr, div, lst], align="stretch")
    b.add("root", "Card", child=root_col)
    return b


# ---------------------------------------------------------------------------
# Hybrid Catalog Builder (for genuinely specialized interactive widgets)
# ---------------------------------------------------------------------------

def _build_hybrid_surface(
    surface_id: str, widget_name: str, data: Dict[str, Any]
) -> _SurfaceBuilder:
    b = _SurfaceBuilder(surface_id, HYBRID_CATALOG_ID)
    widget_props: Dict[str, Any] = {"data": data}
    if widget_name == "PlanningBoardWidget":
        widget_props["isLiveStreaming"] = bool(data.get("is_live_generating"))
    widget_id = b.add("widget", widget_name, **widget_props)
    b.add("root", "Card", child=widget_id)
    return b


BASIC_BUILDERS = {
    "fetch_website_info": _build_websites_surface,
    "analyze_document": _build_document_surface,
    "request_sensitive_action": _build_hitl_surface,
    "schedule_meeting": _build_meeting_surface,
    "pick_meeting_time": _build_meeting_surface,
    "get_weather_data": _build_weather_surface,
    "search_jobs": _build_jobs_surface,
    "search_news": _build_news_surface,
    "search_doctors": _build_doctors_surface,
    "search_medicines": _build_medicines_surface,
    "search_agri_products": _build_agri_surface,
    "convert_currency": _build_currency_surface,
    "search_flights": _build_flights_surface,
    "search_hotels": _build_hotels_surface,
}


def build_a2ui_surface(tool_name: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Build a Google A2UI v0.9 surface envelope for any backend tool output.

    Returns:
        {
          "surfaceId": str,
          "protocolVersion": "v0.9",
          "catalogId": str,
          "mode": "basic" | "hybrid",
          "componentsUsed": list[str],
          "messages": list[dict]
        }
    """
    surface_id = _new_surface_id(tool_name)
    safe_data = data if isinstance(data, dict) else {"value": data}

    if tool_name in BASIC_BUILDERS:
        builder = BASIC_BUILDERS[tool_name](surface_id, safe_data)
        mode = "basic"
    elif tool_name in HYBRID_WIDGET_MAP:
        builder = _build_hybrid_surface(surface_id, HYBRID_WIDGET_MAP[tool_name], safe_data)
        mode = "hybrid"
    else:
        # Generic pure A2UI fallback card for unknown future tools
        builder = _SurfaceBuilder(surface_id, BASIC_CATALOG_ID)
        hdr = builder.header("hdr", "settings", tool_name.replace("_", " ").title(), "Dynamic A2UI Surface")
        div = builder.add("div", "Divider", axis="horizontal")
        rows = [
            builder.add(
                f"kv_{i}",
                "Text",
                text=f"{k}: {str(v)[:200]}",
                variant="body",
            )
            for i, (k, v) in enumerate(list(safe_data.items())[:8])
        ]
        col = builder.add("root_col", "Column", children=[hdr, div, *rows], align="stretch")
        builder.add("root", "Card", child=col)
        mode = "basic"

    return {
        "surfaceId": surface_id,
        "protocolVersion": "v0.9",
        "catalogId": builder.catalog_id,
        "mode": mode,
        "componentsUsed": builder.used_types,
        "messages": builder.build_messages(),
    }


def handle_a2ui_user_action(
    user_action: Dict[str, Any],
    approve_fn: Any = None,
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Process an inbound Google A2UI v0.9 `userAction` message and return
    `(patch_messages, feedback_message)` so the frontend updates the surface live!
    """
    name = _safe_str(user_action.get("name"))
    surface_id = _safe_str(user_action.get("surfaceId"), "default")
    ctx = user_action.get("context") or {}

    if name in ("approve_action", "reject_action"):
        action_id = _safe_str(ctx.get("action_id"))
        note = _safe_str(ctx.get("note"))
        decision = "approve" if name == "approve_action" else "reject"
        if approve_fn and action_id:
            try:
                approve_fn(action_id=action_id, decision=decision)
            except Exception:
                pass
        status_label = "Status: Approved & Executed" if decision == "approve" else "Status: Rejected"
        summary = f"Decision recorded ({decision.upper()})" + (f" • Note: {note}" if note else "")
        return (
            [
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/statusLabel",
                        "value": status_label,
                    },
                },
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/decisionSummary",
                        "value": summary,
                    },
                },
            ],
            f"Action {action_id or ''} {decision}d via A2UI",
        )

    if name == "confirm_meeting":
        slot_val = ctx.get("selected_slot")
        slot_id = slot_val[0] if isinstance(slot_val, list) and slot_val else _safe_str(slot_val, "selected")
        title = _safe_str(ctx.get("title"), "Meeting")
        meet_url = _safe_str(ctx.get("meet_url"), "https://meet.google.com")
        return (
            [
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/statusLabel",
                        "value": "Status: Confirmed",
                    },
                },
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/confirmationText",
                        "value": f"Confirmed slot '{slot_id}' • Calendar invite prepared • {meet_url}",
                    },
                },
            ],
            f"'{title}' confirmed via A2UI!",
        )

    if name == "decline_meeting":
        title = _safe_str(ctx.get("title"), "Meeting")
        return (
            [
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/statusLabel",
                        "value": "Status: Declined",
                    },
                },
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/confirmationText",
                        "value": "Meeting proposal declined. Ask the agent to suggest different times.",
                    },
                },
            ],
            f"'{title}' declined.",
        )

    if name == "reverse_currency":
        frm = _safe_str(ctx.get("from_currency"), "USD")
        to = _safe_str(ctx.get("to_currency"), "BDT")
        amt = float(ctx.get("from_amount") or 100)
        rate = float(ctx.get("rate") or 1)
        inv = float(ctx.get("inverse_rate") or (1 / rate if rate else 1))
        new_from, new_to = to, frm
        new_rate, new_inv = inv, rate
        new_to_amt = round(amt * new_rate, 2)
        return (
            [
                {
                    "version": "v0.9",
                    "updateDataModel": {
                        "surfaceId": surface_id,
                        "path": "/",
                        "value": {
                            "fromCurrency": new_from,
                            "toCurrency": new_to,
                            "fromAmount": amt,
                            "toAmount": new_to_amt,
                            "rate": new_rate,
                            "inverseRate": new_inv,
                            "headline": f"{amt:,.2f} {new_from}  =  {new_to_amt:,.2f} {new_to}",
                            "rateLine": f"1 {new_from} = {new_rate:,.4f} {new_to}   •   1 {new_to} = {new_inv:,.4f} {new_from}",
                        },
                    },
                }
            ],
            f"Swapped to {new_from} → {new_to}",
        )

    return ([], f"Received A2UI action: {name}")
