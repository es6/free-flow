use axum::{Json, Router, extract::Path, http::StatusCode, routing::get};
use serde::Serialize;

pub fn app() -> Router {
    Router::new()
        .route("/health", get(|| async { StatusCode::OK }))
        .route("/api/playback/{title}", get(playback))
}

// The preview only serves assets from one known edition. Vite owns their bytes.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PlaybackPlan {
    primary: &'static str,
    backup: &'static str,
    english_captions: &'static str,
}

#[derive(Serialize)]
struct ApiError {
    code: &'static str,
}

async fn playback(
    Path(title): Path<String>,
) -> Result<Json<PlaybackPlan>, (StatusCode, Json<ApiError>)> {
    if title != "umbra" {
        tracing::info!(status = 404, "playback plan unavailable");
        return Err((
            StatusCode::NOT_FOUND,
            Json(ApiError {
                code: "title_not_found",
            }),
        ));
    }

    tracing::info!(status = 200, "playback plan issued");
    Ok(Json(PlaybackPlan {
        primary: "/fixture/primary.mp4",
        backup: "/fixture/backup.mp4",
        english_captions: "/umbra.en.vtt",
    }))
}
