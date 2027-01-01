def test_search_filter_and_pagination(client, world):
    h = world["manager"]["headers"]
    url = f"/api/projects/{world['project']['id']}/tasks"
    for i in range(5):
        client.post(url, json={"title": f"Bug {i}", "priority": "high"}, headers=h)
    client.post(url, json={"title": "100% coverage", "status": "completed"}, headers=h)

    page = client.get(url, params={"page_size": 2, "page": 3}, headers=h).json()
    assert page["total"] == 6 and len(page["items"]) == 2
    assert client.get(url, params={"q": "bug"}, headers=h).json()["total"] == 5
    assert client.get(url, params={"status": "completed"}, headers=h).json()["total"] == 1
    assert client.get(url, params={"priority": "high"}, headers=h).json()["total"] == 5
    # "%" is searched literally, not treated as a wildcard
    assert client.get(url, params={"q": "%"}, headers=h).json()["total"] == 1
    assert client.get(url, params={"page_size": 1000}, headers=h).status_code == 422


def test_patch_rejects_null_for_required_fields(client, world):
    h = world["manager"]["headers"]
    task = client.post(
        f"/api/projects/{world['project']['id']}/tasks",
        json={"title": "T", "due_date": "2030-01-01"},
        headers=h,
    ).json()
    url = f"/api/tasks/{task['id']}"
    assert client.patch(url, json={"title": None}, headers=h).status_code == 422
    r = client.patch(url, json={"due_date": None}, headers=h)
    assert r.status_code == 200 and r.json()["due_date"] is None


def test_comments_history_and_emails(client, world, outbox):
    manager, member = world["manager"], world["member"]
    task = client.post(
        f"/api/projects/{world['project']['id']}/tasks",
        json={"title": "Landing page", "assignee_id": member["id"]},
        headers=manager["headers"],
    ).json()
    assert outbox[-1] == ("member@example.com", "[TeamFlow] Task assigned: Landing page")

    url = f"/api/tasks/{task['id']}"
    client.patch(url, json={"status": "in_progress"}, headers=member["headers"])
    r = client.post(f"{url}/comments", json={"body": "Started"}, headers=member["headers"])
    assert r.status_code == 201
    assert outbox[-1][0] == "manager@example.com"

    history = client.get(f"{url}/activity", headers=manager["headers"]).json()["items"]
    assert [a["action"] for a in history] == ["comment.added", "task.updated", "task.created"]
    assert history[1]["detail"]["changes"]["status"] == {"from": "todo", "to": "in_progress"}


def test_analytics(client, world):
    h = world["admin"]["headers"]
    url = f"/api/projects/{world['project']['id']}/tasks"
    client.post(url, json={"title": "Late", "due_date": "2020-01-01"}, headers=h)
    client.post(url, json={"title": "Done", "status": "completed"}, headers=h)

    data = client.get(f"/api/orgs/{world['org']['id']}/analytics", headers=h).json()
    assert data["tasks"] == 2 and data["overdue"] == 1 and data["members"] == 3
    assert data["by_status"] == {"todo": 1, "in_progress": 0, "completed": 1}
    assert data["project_progress"][0]["completed"] == 1
    assert data["workload"][0]["full_name"] == "Unassigned"


def test_deletes_cascade_but_history_survives(client, world):
    h = world["admin"]["headers"]
    org, project = world["org"]["id"], world["project"]["id"]
    task = client.post(f"/api/projects/{project}/tasks", json={"title": "T"}, headers=h).json()
    client.post(f"/api/tasks/{task['id']}/comments", json={"body": "x"}, headers=h)
    assert client.delete(f"/api/projects/{project}", headers=h).status_code == 204
    assert client.get(f"/api/tasks/{task['id']}", headers=h).status_code == 404
    actions = [a["action"] for a in client.get(f"/api/orgs/{org}/activity", headers=h).json()["items"]]
    assert "project.deleted" in actions and "comment.added" in actions
    assert client.delete(f"/api/orgs/{org}", headers=h).status_code == 204


def test_org_task_list_and_trend(client, world):
    h = world["admin"]["headers"]
    org = world["org"]["id"]
    url = f"/api/projects/{world['project']['id']}/tasks"
    first = client.post(url, json={"title": "Alpha"}, headers=h).json()
    client.post(url, json={"title": "Beta", "status": "completed"}, headers=h)
    client.patch(f"/api/tasks/{first['id']}", json={"status": "completed"}, headers=h)

    page = client.get(f"/api/orgs/{org}/tasks", params={"q": "alp"}, headers=h).json()
    assert page["total"] == 1 and page["items"][0]["project_name"] == "Website"
    outsider = world["outsider"]["headers"]
    assert client.get(f"/api/orgs/{org}/tasks", headers=outsider).status_code == 404

    trend = client.get(f"/api/orgs/{org}/analytics", headers=h).json()["trend"]
    assert len(trend) == 14
    assert trend[-1]["created"] == 2 and trend[-1]["completed"] == 2
