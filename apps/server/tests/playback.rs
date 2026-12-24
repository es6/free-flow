use axum::{
    body::{Body, to_bytes},
    http::{Request, StatusCode},
};
use serde_json::{Value, json};
use tower::ServiceExt;

async fn get_plan(title: &str) -> (StatusCode, Value) {
    let request = Request::get(format!("/api/playback/{title}"))
        .body(Body::empty())
        .unwrap();
    let response = free_flow_server::app().oneshot(request).await.unwrap();
    let status = response.status();
    let bytes = to_bytes(response.into_body(), 4096).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

#[tokio::test]
async fn umbra_has_distinct_fallback_and_matching_english_track() {
    let (status, body) = get_plan("umbra").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({
            "primary": "/fixture/primary.mp4",
            "backup": "/fixture/backup.mp4",
            "englishCaptions": "/umbra.en.vtt"
        })
    );
}

#[tokio::test]
async fn an_unknown_title_never_receives_another_titles_sources() {
    let (status, body) = get_plan("missing").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body, json!({"code": "title_not_found"}));
}
