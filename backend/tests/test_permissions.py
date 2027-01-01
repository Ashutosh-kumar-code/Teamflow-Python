def test_outsider_cannot_see_anything(client, world):
    h = world["outsider"]["headers"]
    org, project = world["org"]["id"], world["project"]["id"]
    for url in (
        f"/api/orgs/{org}",
        f"/api/orgs/{org}/members",
        f"/api/orgs/{org}/projects",
        f"/api/orgs/{org}/analytics",
        f"/api/orgs/{org}/activity",
        f"/api/projects/{project}",
        f"/api/projects/{project}/tasks",
    ):
        assert client.get(url, headers=h).status_code == 404, url


def test_role_limits(client, world):
    org = world["org"]["id"]
    member, manager = world["member"]["headers"], world["manager"]["headers"]
    r = client.post(f"/api/orgs/{org}/projects", json={"name": "X"}, headers=member)
    assert r.status_code == 403
    r = client.post(
        f"/api/orgs/{org}/members", json={"email": "out@example.com"}, headers=manager
    )
    assert r.status_code == 403


def test_member_task_rules(client, world):
    tasks = f"/api/projects/{world['project']['id']}/tasks"
    member, manager = world["member"], world["manager"]

    theirs = client.post(tasks, json={"title": "Manager task"}, headers=manager["headers"]).json()
    r = client.patch(
        f"/api/tasks/{theirs['id']}", json={"status": "completed"}, headers=member["headers"]
    )
    assert r.status_code == 403
    r = client.post(
        tasks, json={"title": "T", "assignee_id": manager["id"]}, headers=member["headers"]
    )
    assert r.status_code == 403

    client.patch(
        f"/api/tasks/{theirs['id']}",
        json={"assignee_id": member["id"]},
        headers=manager["headers"],
    )
    r = client.patch(
        f"/api/tasks/{theirs['id']}", json={"status": "completed"}, headers=member["headers"]
    )
    assert r.status_code == 200
    assert client.delete(f"/api/tasks/{theirs['id']}", headers=member["headers"]).status_code == 403


def test_last_admin_is_protected(client, world):
    org, admin = world["org"]["id"], world["admin"]
    url = f"/api/orgs/{org}/members/{admin['id']}"
    assert client.patch(url, json={"role": "member"}, headers=admin["headers"]).status_code == 400
    assert client.delete(url, headers=admin["headers"]).status_code == 400


def test_removing_member_unassigns_tasks(client, world):
    org, admin, member = world["org"]["id"], world["admin"], world["member"]
    task = client.post(
        f"/api/projects/{world['project']['id']}/tasks",
        json={"title": "T", "assignee_id": member["id"]},
        headers=admin["headers"],
    ).json()
    r = client.delete(f"/api/orgs/{org}/members/{member['id']}", headers=admin["headers"])
    assert r.status_code == 204
    after = client.get(f"/api/tasks/{task['id']}", headers=admin["headers"]).json()
    assert after["assignee"] is None
    assert client.get(f"/api/tasks/{task['id']}", headers=member["headers"]).status_code == 404


def test_assignee_and_team_must_belong_to_org(client, world):
    admin, outsider = world["admin"], world["outsider"]
    r = client.post(
        f"/api/projects/{world['project']['id']}/tasks",
        json={"title": "T", "assignee_id": outsider["id"]},
        headers=admin["headers"],
    )
    assert r.status_code == 400
    other = client.post("/api/orgs", json={"name": "Other"}, headers=outsider["headers"]).json()
    team = client.post(
        f"/api/orgs/{other['id']}/teams", json={"name": "T"}, headers=outsider["headers"]
    ).json()
    r = client.patch(
        f"/api/projects/{world['project']['id']}",
        json={"team_id": team["id"]},
        headers=admin["headers"],
    )
    assert r.status_code == 400
