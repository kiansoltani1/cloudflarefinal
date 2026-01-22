/**
 * Escalation Radar - Cloudflare Worker with AI-powered feedback classification
 */

interface FeedbackSubmission {
	source: string;
	message: string;
	created_at?: string; // Optional ISO date string
}

interface ClassificationResult {
	escalation: 'RED' | 'YELLOW' | 'GREEN';
	blurb: string;
	easy_win: boolean;
	category: 'bug' | 'feature_request' | 'review' | 'other';
	sentiment: 'positive' | 'negative' | 'neutral';
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname;

		// Handle CORS preflight
		if (request.method === 'OPTIONS') {
			return new Response(null, {
				headers: {
					'Access-Control-Allow-Origin': '*',
					'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
					'Access-Control-Allow-Headers': 'Content-Type',
				},
			});
		}

		// Handle feedback submission
		if (path === '/api/feedback' && request.method === 'POST') {
			return handleFeedbackSubmission(request, env);
		}

		// Handle dashboard
		if (path === '/' && request.method === 'GET') {
			return handleDashboard(request, env);
		}

		// 404 for other routes
		return new Response('Not Found', { status: 404 });
	},
} satisfies ExportedHandler<Env>;

async function handleFeedbackSubmission(request: Request, env: Env): Promise<Response> {
	try {
		const body: FeedbackSubmission = await request.json();
		const source = body.source?.trim() || 'Unknown';
		const message = body.message?.trim();

		if (!message) {
			return jsonResponse({ error: 'Message is required' }, 400);
		}

		// Classify feedback using Workers AI
		const classification = await classifyFeedback(message, env);

		// Use provided created_at or current timestamp
		const createdAt = body.created_at || new Date().toISOString();

		// Store in D1
		const result = await env.feedback_db
			.prepare(
				`INSERT INTO feedback (source, message, escalation, blurb, easy_win, category, sentiment, created_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				source,
				message,
				classification.escalation,
				classification.blurb,
				classification.easy_win ? 1 : 0,
				classification.category,
				classification.sentiment,
				createdAt
			)
			.run();

		return jsonResponse({
			success: true,
			id: result.meta.last_row_id,
			classification,
		});
	} catch (error) {
		console.error('Error processing feedback:', error);
		return jsonResponse(
			{ error: 'Failed to process feedback', details: error instanceof Error ? error.message : 'Unknown error' },
			500
		);
	}
}

function mockClassifyFeedback(message: string): ClassificationResult {
	// Mock classifier for local development using keyword matching
	const text = message.toLowerCase();
	
	// RED indicators: critical, blocking, security, payment, revenue, outage, broken, cannot access
	const redKeywords = [
		'cannot access', 'broken', 'down', 'outage', 'critical', 'security', 'vulnerability',
		'payment', 'transaction', 'revenue', 'data loss', 'exposed', 'authentication failure',
		'threatening to cancel', 'major issues', 'completely broken', 'completely down'
	];
	
	// GREEN indicators: praise, positive, love, great, helpful, nice, suggestion (minor)
	const greenKeywords = [
		'love', 'great', 'helpful', 'nice', 'good', 'excellent', 'awesome', 'wonderful',
		'minor suggestion', 'could we add', 'would love', 'maybe we could'
	];
	
	// Easy win indicators: typo, spelling, small change, quick fix
	const easyWinKeywords = [
		'typo', 'spelling', 'grammar', 'recieve', 'recieved', 'quick fix', 'small change',
		'minor', 'small issue'
	];
	
	// Category detection
	const bugKeywords = ['bug', 'broken', 'crash', 'error', 'issue', 'problem', 'not working', 'fails', 'failing', 'down', 'outage'];
	const featureRequestKeywords = ['feature', 'request', 'would be great', 'could we add', 'suggestion', 'would love', 'maybe we could', 'should have'];
	const reviewKeywords = ['review', 'rating', 'stars', 'app store', 'play store', 'feedback form'];
	
	// Sentiment detection
	const positiveKeywords = ['love', 'great', 'helpful', 'nice', 'good', 'excellent', 'awesome', 'wonderful', 'amazing', 'perfect', 'fantastic'];
	const negativeKeywords = ['hate', 'terrible', 'awful', 'horrible', 'frustrating', 'annoying', 'disappointed', 'worst', 'bad', 'poor', 'broken', 'down'];
	
	// Check for RED
	const isRed = redKeywords.some(keyword => text.includes(keyword));
	
	// Check for GREEN (but not if it's RED)
	const isGreen = !isRed && greenKeywords.some(keyword => text.includes(keyword));
	
	// Check for easy win
	const isEasyWin = easyWinKeywords.some(keyword => text.includes(keyword));
	
	// Determine category
	let category: 'bug' | 'feature_request' | 'review' | 'other';
	if (bugKeywords.some(keyword => text.includes(keyword))) {
		category = 'bug';
	} else if (featureRequestKeywords.some(keyword => text.includes(keyword))) {
		category = 'feature_request';
	} else if (reviewKeywords.some(keyword => text.includes(keyword))) {
		category = 'review';
	} else {
		category = 'other';
	}
	
	// Determine sentiment
	let sentiment: 'positive' | 'negative' | 'neutral';
	if (positiveKeywords.some(keyword => text.includes(keyword))) {
		sentiment = 'positive';
	} else if (negativeKeywords.some(keyword => text.includes(keyword))) {
		sentiment = 'negative';
	} else {
		sentiment = 'neutral';
	}
	
	let escalation: 'RED' | 'YELLOW' | 'GREEN';
	let blurb: string;
	
	if (isRed) {
		escalation = 'RED';
		blurb = 'Critical issue requiring immediate attention due to system outage, security concern, or revenue impact.';
	} else if (isGreen) {
		escalation = 'GREEN';
		blurb = 'Low priority item - positive feedback or minor suggestion that can be addressed when time permits.';
	} else {
		escalation = 'YELLOW';
		blurb = 'Important but non-blocking issue or feature request that should be addressed soon.';
	}
	
	return {
		escalation,
		blurb,
		easy_win: isEasyWin,
		category,
		sentiment,
	};
}

async function classifyFeedback(message: string, env: Env): Promise<ClassificationResult> {
	// Try to use Workers AI if available (remote mode)
	// Fall back to mock classifier for local mode
	
	try {
		// Check if AI binding is available and functional
		if (!env.AI) {
			console.log('AI binding not available, using mock classifier');
			return mockClassifyFeedback(message);
		}

		console.log('Calling Workers AI...');
		const response = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
			messages: [
				{
					role: 'system',
					content: 'You are a helpful assistant that classifies feedback. Always respond with valid JSON only, no additional text.',
				},
				{
					role: 'user',
					content: `You are a feedback classification system for Escalation Radar. Analyze the following customer feedback and classify it.

Escalation Levels:
- RED: Critical issues requiring immediate attention (bugs, security issues, data loss, service outages, severe user frustration, revenue impact)
- YELLOW: Important issues that should be addressed soon (feature requests, moderate bugs, usability concerns)
- GREEN: Low priority items (nice-to-have features, minor suggestions, positive feedback)

Categories:
- bug: Reports of broken functionality, errors, crashes, or technical issues
- feature_request: Requests for new features or capabilities
- review: App store reviews, ratings, or general product reviews
- other: Anything that doesn't fit the above categories

Sentiment:
- positive: Expresses satisfaction, praise, or positive feelings
- negative: Expresses dissatisfaction, frustration, or negative feelings
- neutral: Factual statements without clear emotional tone

Easy Win: Flag as true if this can be fixed or implemented quickly with minimal effort (e.g., typos, small UI tweaks, quick configuration changes).

Feedback: "${message}"

Respond with ONLY a JSON object in this exact format (no markdown, no code blocks, just the JSON):
{
  "escalation": "RED" | "YELLOW" | "GREEN",
  "blurb": "A one-sentence explanation of why this classification was chosen",
  "easy_win": true | false,
  "category": "bug" | "feature_request" | "review" | "other",
  "sentiment": "positive" | "negative" | "neutral"
}`,
				},
			],
			max_tokens: 200,
		});

		console.log('AI response received:', JSON.stringify(response).substring(0, 200));
		
		// Handle different response formats
		let responseText = '';
		if (typeof response === 'string') {
			responseText = response;
		} else if (response && typeof response === 'object') {
			// Workers AI returns response in response.text or response.response
			responseText = (response as any).response || (response as any).text || JSON.stringify(response);
		}
		
		if (!responseText) {
			throw new Error('Empty AI response');
		}
		
		// Clean up response - remove markdown code blocks if present
		responseText = responseText.trim();
		if (responseText.startsWith('```')) {
			responseText = responseText.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
		}
		
		// Extract JSON from the response (AI might add extra text)
		const jsonMatch = responseText.match(/\{[\s\S]*\}/);
		if (!jsonMatch) {
			throw new Error(`No JSON found in AI response: ${responseText.substring(0, 100)}`);
		}

		const parsed = JSON.parse(jsonMatch[0]) as any;

		// Validate and normalize the response
		const escalation = parsed.escalation || parsed.escalation_level;
		if (!escalation || !['RED', 'YELLOW', 'GREEN'].includes(escalation)) {
			throw new Error(`Invalid escalation level: ${escalation}`);
		}

		const category = parsed.category || 'other';
		if (!['bug', 'feature_request', 'review', 'other'].includes(category)) {
			throw new Error(`Invalid category: ${category}`);
		}

		const sentiment = parsed.sentiment || 'neutral';
		if (!['positive', 'negative', 'neutral'].includes(sentiment)) {
			throw new Error(`Invalid sentiment: ${sentiment}`);
		}

		return {
			escalation: escalation as 'RED' | 'YELLOW' | 'GREEN',
			blurb: parsed.blurb || parsed.explanation || 'No explanation provided',
			easy_win: Boolean(parsed.easy_win),
			category: category as 'bug' | 'feature_request' | 'review' | 'other',
			sentiment: sentiment as 'positive' | 'negative' | 'neutral',
		};
	} catch (error) {
		console.log('AI classification unavailable, using mock classifier:', error instanceof Error ? error.message : 'Unknown error');
		// Use mock classifier if AI is not available (local mode)
		return mockClassifyFeedback(message);
	}
}

async function handleDashboard(request: Request, env: Env): Promise<Response> {
	try {
		// Check if database binding is available
		if (!env.feedback_db) {
			console.error('Database binding not available');
			return new Response(
				'<html><body><h1>Database Error</h1><p>Database binding not configured. Please check your wrangler.jsonc configuration.</p></body></html>', 
				{ 
					status: 500,
					headers: { 'Content-Type': 'text/html' }
				}
			);
		}

		// Fetch all feedback with category and sentiment
		const feedback = await env.feedback_db
			.prepare(
				`SELECT id, source, message, escalation, blurb, easy_win, category, sentiment, created_at
				 FROM feedback
				 ORDER BY created_at DESC`
			)
			.all<{
				id: number;
				source: string;
				message: string;
				escalation: 'RED' | 'YELLOW' | 'GREEN';
				blurb: string;
				easy_win: number;
				category: 'bug' | 'feature_request' | 'review' | 'other' | null;
				sentiment: 'positive' | 'negative' | 'neutral' | null;
				created_at: string;
			}>();

		// Check if query was successful (D1 returns success property)
		if (feedback && 'success' in feedback && !feedback.success) {
			const errorMsg = (feedback as any).error || 'Unknown database error';
			console.error('Database query failed:', errorMsg);
			return new Response(
				`<html><body><h1>Database Query Error</h1><p>${escapeHtml(String(errorMsg))}</p><p>Make sure the database migrations have been run: <code>wrangler d1 migrations apply feedback_db</code></p></body></html>`, 
				{ 
					status: 500,
					headers: { 'Content-Type': 'text/html' }
				}
			);
		}

		const feedbackItems = (feedback?.results || []);

		// Group by escalation level
		const grouped = {
			RED: feedbackItems.filter((f) => f.escalation === 'RED'),
			YELLOW: feedbackItems.filter((f) => f.escalation === 'YELLOW'),
			GREEN: feedbackItems.filter((f) => f.escalation === 'GREEN'),
		};

		// Group by category
		const byCategory = {
			bug: feedbackItems.filter((f) => f.category === 'bug'),
			feature_request: feedbackItems.filter((f) => f.category === 'feature_request'),
			review: feedbackItems.filter((f) => f.category === 'review'),
			other: feedbackItems.filter((f) => f.category === 'other' || !f.category),
		};

		// Group by source
		const sourceCounts: Record<string, number> = {};
		feedbackItems.forEach((f) => {
			sourceCounts[f.source] = (sourceCounts[f.source] || 0) + 1;
		});

		// Prepare time series data for volume over time by category
		const volumeByMonthByCategory: Record<string, { bug: number; feature_request: number; review: number; other: number }> = {};
		feedbackItems.forEach((f) => {
			const date = new Date(f.created_at);
			const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
			if (!volumeByMonthByCategory[monthKey]) {
				volumeByMonthByCategory[monthKey] = { bug: 0, feature_request: 0, review: 0, other: 0 };
			}
			const category = f.category || 'other';
			volumeByMonthByCategory[monthKey][category as keyof typeof volumeByMonthByCategory[string]]++;
		});

		// Prepare sentiment over time data
		const sentimentByMonth: Record<string, { positive: number; negative: number; neutral: number }> = {};
		feedbackItems.forEach((f) => {
			const date = new Date(f.created_at);
			const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
			if (!sentimentByMonth[monthKey]) {
				sentimentByMonth[monthKey] = { positive: 0, negative: 0, neutral: 0 };
			}
			const sentiment = f.sentiment || 'neutral';
			sentimentByMonth[monthKey][sentiment]++;
		});

		const html = generateDashboardHTML(byCategory, sourceCounts, volumeByMonthByCategory, sentimentByMonth, feedbackItems);
		return new Response(html, {
			headers: {
				'Content-Type': 'text/html',
			},
		});
	} catch (error) {
		console.error('Error loading dashboard:', error);
		const errorMessage = error instanceof Error ? error.message : 'Unknown error';
		const errorStack = error instanceof Error ? error.stack : '';
		
		// Check if it's a database table missing error
		const isTableMissing = errorMessage.toLowerCase().includes('no such table') || 
		                      errorMessage.toLowerCase().includes('does not exist');
		
		const errorHtml = isTableMissing
			? `<html><body><h1>Database Table Missing</h1><p>The feedback table does not exist in your database.</p><p>Please run migrations:</p><pre>wrangler d1 migrations apply feedback_db</pre><p>Error details: ${escapeHtml(errorMessage)}</p></body></html>`
			: `<html><body><h1>Error Loading Dashboard</h1><p>${escapeHtml(errorMessage)}</p>${errorStack ? `<pre>${escapeHtml(errorStack)}</pre>` : ''}</body></html>`;
		
		return new Response(errorHtml, { 
			status: 500,
			headers: { 'Content-Type': 'text/html' }
		});
	}
}

function generateDashboardHTML(
	byCategory: {
		bug: Array<any>;
		feature_request: Array<any>;
		review: Array<any>;
		other: Array<any>;
	},
	sourceCounts: Record<string, number>,
	volumeByMonthByCategory: Record<string, { bug: number; feature_request: number; review: number; other: number }>,
	sentimentByMonth: Record<string, { positive: number; negative: number; neutral: number }>,
	allItems: Array<any>
): string {
	// Helper to get source icon
	const getSourceIcon = (source: string): string => {
		const lower = source.toLowerCase();
		if (lower.includes('jira')) return '🎫';
		if (lower.includes('dropbox') || lower.includes('drop box')) return '📦';
		if (lower.includes('support') || lower.includes('ticket')) return '🎟️';
		if (lower.includes('app store') || lower.includes('play store')) return '📱';
		if (lower.includes('review')) return '⭐';
		if (lower.includes('survey')) return '📊';
		if (lower.includes('email')) return '📧';
		return '📝';
	};

	// Helper to format month labels
	const formatMonth = (monthKey: string): string => {
		const [year, month] = monthKey.split('-');
		const date = new Date(parseInt(year), parseInt(month) - 1);
		return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
	};

	// Get sorted months for charts
	const sortedMonths = Object.keys(volumeByMonthByCategory).sort();
	const maxVolume = Math.max(...sortedMonths.map(m => {
		const data = volumeByMonthByCategory[m];
		return data.bug + data.feature_request + data.review + data.other;
	}), 1);
	const chartHeight = 200;

	// Render volume chart by category (stacked bars)
	const renderVolumeChart = (): string => {
		if (sortedMonths.length === 0) return '<div class="empty-state">No data available</div>';
		
		const barWidth = Math.max(30, 400 / sortedMonths.length);
		return `
			<svg viewBox="0 0 ${Math.max(400, sortedMonths.length * barWidth)} ${chartHeight + 40}" class="chart">
				${sortedMonths.map((month, i) => {
					const data = volumeByMonthByCategory[month];
					const total = data.bug + data.feature_request + data.review + data.other;
					if (total === 0) return '';
					
					const bugHeight = (data.bug / maxVolume) * chartHeight;
					const featureHeight = (data.feature_request / maxVolume) * chartHeight;
					const reviewHeight = (data.review / maxVolume) * chartHeight;
					const otherHeight = (data.other / maxVolume) * chartHeight;
					
					const x = i * barWidth;
					let yPos = chartHeight;
					
					return `
						<g>
							<rect x="${x}" y="${yPos - bugHeight}" width="${barWidth - 4}" height="${bugHeight}" 
								  fill="#ef4444" rx="2" title="Bugs: ${data.bug}"/>
							<rect x="${x}" y="${yPos - bugHeight - featureHeight}" width="${barWidth - 4}" height="${featureHeight}" 
								  fill="#667eea" rx="2" title="Feature Requests: ${data.feature_request}"/>
							<rect x="${x}" y="${yPos - bugHeight - featureHeight - reviewHeight}" width="${barWidth - 4}" height="${reviewHeight}" 
								  fill="#f59e0b" rx="2" title="Reviews: ${data.review}"/>
							<rect x="${x}" y="${yPos - bugHeight - featureHeight - reviewHeight - otherHeight}" width="${barWidth - 4}" height="${otherHeight}" 
								  fill="#6b7280" rx="2" title="Other: ${data.other}"/>
							<text x="${x + barWidth / 2}" y="${chartHeight + 20}" 
								  text-anchor="middle" font-size="10" fill="#666">
								${formatMonth(month)}
							</text>
							${total > 0 ? `<text x="${x + barWidth / 2}" y="${yPos - bugHeight - featureHeight - reviewHeight - otherHeight - 5}" 
								  text-anchor="middle" font-size="11" font-weight="bold" fill="#333">
								${total}
							</text>` : ''}
						</g>
					`;
				}).join('')}
			</svg>
		`;
	};

	// Render sentiment chart
	const renderSentimentChart = (): string => {
		if (sortedMonths.length === 0) return '<div class="empty-state">No data available</div>';
		
		const barWidth = Math.max(30, 400 / sortedMonths.length);
		return `
			<svg viewBox="0 0 ${Math.max(400, sortedMonths.length * barWidth)} ${chartHeight + 40}" class="chart">
				${sortedMonths.map((month, i) => {
					const data = sentimentByMonth[month] || { positive: 0, negative: 0, neutral: 0 };
					const total = data.positive + data.negative + data.neutral;
					if (total === 0) return '';
					
					const posHeight = (data.positive / total) * chartHeight;
					const negHeight = (data.negative / total) * chartHeight;
					const neutHeight = (data.neutral / total) * chartHeight;
					
					const x = i * barWidth;
					let yPos = chartHeight;
					
					return `
						<g>
							<rect x="${x}" y="${yPos - posHeight}" width="${barWidth - 4}" height="${posHeight}" 
								  fill="#10b981" rx="2"/>
							<rect x="${x}" y="${yPos - posHeight - neutHeight}" width="${barWidth - 4}" height="${neutHeight}" 
								  fill="#f59e0b" rx="2"/>
							<rect x="${x}" y="${yPos - posHeight - neutHeight - negHeight}" width="${barWidth - 4}" height="${negHeight}" 
								  fill="#ef4444" rx="2"/>
							<text x="${x + barWidth / 2}" y="${chartHeight + 20}" 
								  text-anchor="middle" font-size="10" fill="#666">
								${formatMonth(month)}
							</text>
						</g>
					`;
				}).join('')}
			</svg>
		`;
	};
	// Get bug seriousness level (!, !!, !!!)
	const getBugSeriousness = (item: any): string => {
		if (item.category !== 'bug') return '';
		const escalation = item.escalation || 'YELLOW';
		if (escalation === 'RED') return '!!!';
		if (escalation === 'YELLOW') return '!!';
		return '!';
	};

	const renderFeedbackCard = (item: any, showSeriousness = false) => {
		const isEasyWin = item.easy_win === 1;
		const date = new Date(item.created_at).toLocaleString();
		const category = item.category || 'other';
		const sentiment = item.sentiment || 'neutral';
		const isBug = category === 'bug';
		
		// Only use colors for bugs
		const bugColors = {
			RED: { bg: '#fee2e2', border: '#ef4444', text: '#991b1b' },
			YELLOW: { bg: '#fef3c7', border: '#f59e0b', text: '#92400e' },
			GREEN: { bg: '#d1fae5', border: '#10b981', text: '#065f46' },
		};
		const escalation = item.escalation || 'YELLOW';
		const colors = isBug ? bugColors[escalation] : { bg: 'white', border: '#e5e7eb', text: '#333' };
		const seriousness = showSeriousness ? getBugSeriousness(item) : '';
		
		const categoryLabels: Record<string, string> = {
			bug: '🐛 Bug',
			feature_request: '✨ Feature Request',
			review: '⭐ Review',
			other: '📋 Other'
		};
		
		const sentimentColors: Record<string, string> = {
			positive: '#10b981',
			negative: '#ef4444',
			neutral: '#6b7280'
		};

		return `
			<div class="feedback-card ${isEasyWin ? 'easy-win' : ''} ${isBug ? 'bug-card' : ''}" 
				 style="background: ${colors.bg}; border-left: 4px solid ${colors.border}; cursor: pointer;"
				 onclick="showFeedbackDetail(${item.id})">
				${isEasyWin ? '<div class="easy-win-badge">⭐ Easy Win</div>' : ''}
				${seriousness ? `<div class="seriousness-badge">${seriousness}</div>` : ''}
				<div class="source-row">
					<span class="source-icon">${getSourceIcon(item.source)}</span>
					<span class="source">${escapeHtml(item.source)}</span>
					<span class="category-badge" style="background: ${sentimentColors[sentiment]}20; color: ${sentimentColors[sentiment]};">
						${categoryLabels[category]}
					</span>
				</div>
				<div class="feedback-text">${escapeHtml(item.message)}</div>
				<div class="blurb" style="color: ${colors.text};">${escapeHtml(item.blurb)}</div>
				<div class="meta">
					<span class="id">#${item.id}</span>
					<span class="date">${escapeHtml(date)}</span>
				</div>
			</div>
		`;
	};

	const totalItems = allItems.length;
	
	// Calculate sentiment totals
	const sentimentTotals = {
		positive: allItems.filter(f => f.sentiment === 'positive').length,
		negative: allItems.filter(f => f.sentiment === 'negative').length,
		neutral: allItems.filter(f => f.sentiment === 'neutral' || !f.sentiment).length,
	};
	
	// Prepare data for modals (JSON stringified for JavaScript)
	const bugsData = JSON.stringify(byCategory.bug.map(item => ({
		...item,
		seriousness: getBugSeriousness(item)
	})));
	const featureRequestsData = JSON.stringify(byCategory.feature_request);
	const reviewsData = JSON.stringify(byCategory.review);
	const otherData = JSON.stringify(byCategory.other);
	const allItemsData = JSON.stringify(allItems);

	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Escalation Radar Dashboard</title>
	<style>
		* {
			margin: 0;
			padding: 0;
			box-sizing: border-box;
		}
		body {
			font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
			background: #f5f5f5;
			color: #333;
			line-height: 1.6;
		}
		.header {
			background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
			color: white;
			padding: 2rem;
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
		}
		.header h1 {
			font-size: 2rem;
			margin-bottom: 0.5rem;
		}
		.header p {
			opacity: 0.9;
		}
		.container {
			max-width: 1400px;
			margin: 0 auto;
			padding: 2rem;
		}
		.stats {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
			gap: 1rem;
			margin-bottom: 2rem;
		}
		.stat-card {
			background: white;
			padding: 1.5rem;
			border-radius: 8px;
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
		}
		.stat-card h3 {
			font-size: 0.875rem;
			text-transform: uppercase;
			color: #666;
			margin-bottom: 0.5rem;
		}
		.stat-card .number {
			font-size: 2rem;
			font-weight: bold;
		}
		.stat-card.red .number { color: #ef4444; }
		.stat-card.yellow .number { color: #f59e0b; }
		.stat-card.green .number { color: #10b981; }
		.viz-grid {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
			gap: 1.5rem;
			margin-bottom: 2rem;
		}
		.viz-card {
			background: white;
			padding: 1.5rem;
			border-radius: 8px;
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
		}
		.viz-card h3 {
			font-size: 1rem;
			margin-bottom: 1rem;
			color: #333;
		}
		.source-list {
			display: flex;
			flex-direction: column;
			gap: 0.75rem;
		}
		.source-item {
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: 0.75rem;
			background: #f9fafb;
			border-radius: 6px;
		}
		.source-item-left {
			display: flex;
			align-items: center;
			gap: 0.75rem;
		}
		.source-icon {
			font-size: 1.5rem;
		}
		.category-list {
			display: grid;
			grid-template-columns: repeat(2, 1fr);
			gap: 1rem;
		}
		.category-item {
			padding: 1rem;
			background: #f9fafb;
			border-radius: 6px;
			text-align: center;
		}
		.category-item .label {
			font-size: 0.875rem;
			color: #666;
			margin-bottom: 0.5rem;
		}
		.category-item .number {
			font-size: 2rem;
			font-weight: bold;
		}
		.chart {
			width: 100%;
			height: auto;
		}
		.chart-container {
			overflow-x: auto;
		}
		.section {
			margin-bottom: 3rem;
		}
		.section-header {
			display: flex;
			align-items: center;
			justify-content: space-between;
			margin-bottom: 1rem;
		}
		.section-title {
			font-size: 1.5rem;
			font-weight: bold;
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		.section-title.red { color: #ef4444; }
		.section-title.yellow { color: #f59e0b; }
		.section-title.green { color: #10b981; }
		.count-badge {
			background: #e5e7eb;
			padding: 0.25rem 0.75rem;
			border-radius: 12px;
			font-size: 0.875rem;
			font-weight: normal;
		}
		.feedback-grid {
			display: grid;
			gap: 1rem;
		}
		.feedback-card {
			background: white;
			padding: 1.5rem;
			border-radius: 8px;
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
			position: relative;
			transition: transform 0.2s, box-shadow 0.2s;
		}
		.feedback-card:hover {
			transform: translateY(-2px);
			box-shadow: 0 4px 8px rgba(0,0,0,0.15);
		}
		.feedback-card.easy-win {
			border: 2px solid #10b981;
			box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.1);
		}
		.easy-win-badge {
			position: absolute;
			top: 1rem;
			right: 1rem;
			background: #10b981;
			color: white;
			padding: 0.25rem 0.75rem;
			border-radius: 12px;
			font-size: 0.75rem;
			font-weight: bold;
		}
		.source-row {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			margin-bottom: 0.75rem;
		}
		.source-icon {
			font-size: 1.25rem;
		}
		.source {
			font-size: 0.75rem;
			text-transform: uppercase;
			color: #666;
			font-weight: 600;
			letter-spacing: 0.5px;
			flex: 1;
		}
		.category-badge {
			padding: 0.25rem 0.5rem;
			border-radius: 4px;
			font-size: 0.7rem;
			font-weight: 600;
		}
		.feedback-text {
			font-size: 1rem;
			margin-bottom: 0.75rem;
			font-weight: 500;
		}
		.blurb {
			font-size: 0.875rem;
			margin-bottom: 1rem;
			font-style: italic;
		}
		.meta {
			display: flex;
			justify-content: space-between;
			font-size: 0.75rem;
			color: #666;
		}
		.empty-state {
			text-align: center;
			padding: 3rem;
			color: #999;
			background: white;
			border-radius: 8px;
		}
		.category-tile {
			background: white;
			padding: 2rem;
			border-radius: 8px;
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
			cursor: pointer;
			transition: transform 0.2s, box-shadow 0.2s;
			text-align: center;
		}
		.category-tile:hover {
			transform: translateY(-4px);
			box-shadow: 0 4px 12px rgba(0,0,0,0.15);
		}
		.category-tile.bug {
			border-top: 4px solid #ef4444;
		}
		.category-tile.feature_request {
			border-top: 4px solid #667eea;
		}
		.category-tile.review {
			border-top: 4px solid #f59e0b;
		}
		.category-tile.other {
			border-top: 4px solid #6b7280;
		}
		.category-tile .icon {
			font-size: 3rem;
			margin-bottom: 0.5rem;
		}
		.category-tile .label {
			font-size: 1.25rem;
			font-weight: bold;
			margin-bottom: 0.5rem;
		}
		.category-tile .count {
			font-size: 2.5rem;
			font-weight: bold;
		}
		.seriousness-badge {
			position: absolute;
			top: 1rem;
			left: 1rem;
			background: #ef4444;
			color: white;
			padding: 0.5rem 0.75rem;
			border-radius: 6px;
			font-size: 1.25rem;
			font-weight: bold;
		}
		.modal {
			display: none;
			position: fixed;
			top: 0;
			left: 0;
			width: 100%;
			height: 100%;
			background: rgba(0,0,0,0.5);
			z-index: 1000;
			overflow-y: auto;
		}
		.modal.active {
			display: flex;
			align-items: center;
			justify-content: center;
		}
		.modal-content {
			background: white;
			border-radius: 8px;
			padding: 2rem;
			max-width: 900px;
			width: 90%;
			max-height: 90vh;
			overflow-y: auto;
			position: relative;
			margin: 2rem;
		}
		.modal-header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-bottom: 1.5rem;
		}
		.modal-close {
			background: none;
			border: none;
			font-size: 2rem;
			cursor: pointer;
			color: #666;
		}
		.modal-close:hover {
			color: #333;
		}
		.sentiment-overview {
			display: grid;
			grid-template-columns: repeat(3, 1fr);
			gap: 1rem;
			margin-bottom: 2rem;
		}
		.sentiment-card {
			background: white;
			padding: 1.5rem;
			border-radius: 8px;
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
			text-align: center;
		}
		.sentiment-card.positive { border-top: 4px solid #10b981; }
		.sentiment-card.negative { border-top: 4px solid #ef4444; }
		.sentiment-card.neutral { border-top: 4px solid #6b7280; }
		.sentiment-card .label {
			font-size: 0.875rem;
			color: #666;
			margin-bottom: 0.5rem;
		}
		.sentiment-card .number {
			font-size: 2rem;
			font-weight: bold;
		}
		@media (max-width: 768px) {
			.container {
				padding: 1rem;
			}
			.category-tiles {
				grid-template-columns: 1fr;
			}
			.viz-grid {
				grid-template-columns: 1fr;
			}
			.sentiment-overview {
				grid-template-columns: 1fr;
			}
		}
	</style>
</head>
<body>
	<div class="header">
		<h1>📊 Escalation Radar</h1>
		<p>AI-powered feedback classification and prioritization for Product Managers</p>
	</div>
	<div class="container">
		<div class="sentiment-overview">
			<div class="sentiment-card positive">
				<div class="label">😊 Positive</div>
				<div class="number" style="color: #10b981;">${sentimentTotals.positive}</div>
			</div>
			<div class="sentiment-card negative">
				<div class="label">😞 Negative</div>
				<div class="number" style="color: #ef4444;">${sentimentTotals.negative}</div>
			</div>
			<div class="sentiment-card neutral">
				<div class="label">😐 Neutral</div>
				<div class="number" style="color: #6b7280;">${sentimentTotals.neutral}</div>
			</div>
		</div>

		<div class="category-tiles" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1.5rem; margin-bottom: 2rem;">
			<div class="category-tile bug" onclick="showCategoryModal('bug')">
				<div class="icon">🐛</div>
				<div class="label">Bugs</div>
				<div class="count" style="color: #ef4444;">${byCategory.bug.length}</div>
			</div>
			<div class="category-tile feature_request" onclick="showCategoryModal('feature_request')">
				<div class="icon">✨</div>
				<div class="label">Feature Requests</div>
				<div class="count" style="color: #667eea;">${byCategory.feature_request.length}</div>
			</div>
			<div class="category-tile review" onclick="showCategoryModal('review')">
				<div class="icon">⭐</div>
				<div class="label">Reviews</div>
				<div class="count" style="color: #f59e0b;">${byCategory.review.length}</div>
			</div>
			<div class="category-tile other" onclick="showCategoryModal('other')">
				<div class="icon">📋</div>
				<div class="label">Other</div>
				<div class="count" style="color: #6b7280;">${byCategory.other.length}</div>
			</div>
		</div>

		<div class="viz-grid">
			<div class="viz-card">
				<h3>📊 Feedback Sources</h3>
				<div class="source-list">
					${Object.entries(sourceCounts)
						.sort((a, b) => b[1] - a[1])
						.slice(0, 10)
						.map(([source, count]) => `
							<div class="source-item">
								<div class="source-item-left">
									<span class="source-icon">${getSourceIcon(source)}</span>
									<span>${escapeHtml(source)}</span>
								</div>
								<span style="font-weight: bold; color: #667eea;">${count}</span>
							</div>
						`).join('')}
					${Object.keys(sourceCounts).length === 0 ? '<div class="empty-state">No sources yet</div>' : ''}
				</div>
			</div>

			<div class="viz-card">
				<h3>📈 Volume Over Time by Category</h3>
				<div class="chart-container">
					${renderVolumeChart()}
				</div>
				<div style="margin-top: 1rem; display: flex; gap: 1rem; justify-content: center; font-size: 0.75rem; flex-wrap: wrap;">
					<span style="color: #ef4444;">● Bugs</span>
					<span style="color: #667eea;">● Feature Requests</span>
					<span style="color: #f59e0b;">● Reviews</span>
					<span style="color: #6b7280;">● Other</span>
				</div>
			</div>

			<div class="viz-card">
				<h3>😊 Sentiment Over Time</h3>
				<div class="chart-container">
					${renderSentimentChart()}
				</div>
				<div style="margin-top: 1rem; display: flex; gap: 1rem; justify-content: center; font-size: 0.75rem;">
					<span style="color: #10b981;">● Positive</span>
					<span style="color: #f59e0b;">● Neutral</span>
					<span style="color: #ef4444;">● Negative</span>
				</div>
			</div>
		</div>
	</div>

	<!-- Category Modal -->
	<div id="categoryModal" class="modal" onclick="if(event.target === this) closeCategoryModal()">
		<div class="modal-content" onclick="event.stopPropagation()">
			<div class="modal-header">
				<h2 id="modalTitle">Category Items</h2>
				<button class="modal-close" onclick="closeCategoryModal()">&times;</button>
			</div>
			<div id="modalContent" class="feedback-grid"></div>
		</div>
	</div>

	<!-- Feedback Detail Modal -->
	<div id="detailModal" class="modal" onclick="if(event.target === this) closeDetailModal()">
		<div class="modal-content" onclick="event.stopPropagation()">
			<div class="modal-header">
				<h2>Feedback Details</h2>
				<button class="modal-close" onclick="closeDetailModal()">&times;</button>
			</div>
			<div id="detailContent"></div>
		</div>
	</div>

	<script>
		const bugsData = ${bugsData};
		const featureRequestsData = ${featureRequestsData};
		const reviewsData = ${reviewsData};
		const otherData = ${otherData};
		const allItemsData = ${allItemsData};

		function showCategoryModal(category) {
			const modal = document.getElementById('categoryModal');
			const title = document.getElementById('modalTitle');
			const content = document.getElementById('modalContent');
			
			let data, categoryName;
			if (category === 'bug') {
				data = bugsData;
				categoryName = '🐛 Bugs';
			} else if (category === 'feature_request') {
				data = featureRequestsData;
				categoryName = '✨ Feature Requests';
			} else if (category === 'review') {
				data = reviewsData;
				categoryName = '⭐ Reviews';
			} else {
				data = otherData;
				categoryName = '📋 Other';
			}
			
			title.textContent = categoryName;
			content.innerHTML = data.length === 0 
				? '<div class="empty-state">No items in this category</div>'
				: data.map(item => renderFeedbackCard(item, category === 'bug')).join('');
			
			modal.classList.add('active');
		}

		function closeCategoryModal() {
			document.getElementById('categoryModal').classList.remove('active');
		}

		function showFeedbackDetail(id) {
			const item = allItemsData.find(f => f.id === id);
			if (!item) return;
			
			const modal = document.getElementById('detailModal');
			const content = document.getElementById('detailContent');
			const date = new Date(item.created_at).toLocaleString();
			const category = item.category || 'other';
			const sentiment = item.sentiment || 'neutral';
			const seriousness = category === 'bug' ? getBugSeriousness(item) : '';
			
			const categoryLabels = {
				bug: '🐛 Bug',
				feature_request: '✨ Feature Request',
				review: '⭐ Review',
				other: '📋 Other'
			};
			
			const sentimentLabels = {
				positive: '😊 Positive',
				negative: '😞 Negative',
				neutral: '😐 Neutral'
			};
			
			content.innerHTML = \`
				<div style="padding: 1rem;">
					<div style="display: flex; gap: 1rem; margin-bottom: 1.5rem; flex-wrap: wrap;">
						<span style="padding: 0.5rem 1rem; background: #f3f4f6; border-radius: 6px;">
							\${categoryLabels[category] || '📋 Other'}
						</span>
						<span style="padding: 0.5rem 1rem; background: #f3f4f6; border-radius: 6px;">
							\${sentimentLabels[sentiment] || '😐 Neutral'}
						</span>
						\${seriousness ? \`<span style="padding: 0.5rem 1rem; background: #fee2e2; border-radius: 6px; color: #991b1b; font-weight: bold;">
							Seriousness: \${seriousness}
						</span>\` : ''}
					</div>
					<div style="margin-bottom: 1rem;">
						<strong>Source:</strong> \${escapeHtml(item.source)}
					</div>
					<div style="margin-bottom: 1rem;">
						<strong>Message:</strong>
						<div style="margin-top: 0.5rem; padding: 1rem; background: #f9fafb; border-radius: 6px;">
							\${escapeHtml(item.message)}
						</div>
					</div>
					<div style="margin-bottom: 1rem;">
						<strong>AI Classification:</strong>
						<div style="margin-top: 0.5rem; padding: 1rem; background: #f9fafb; border-radius: 6px; font-style: italic;">
							\${escapeHtml(item.blurb)}
						</div>
					</div>
					<div style="margin-bottom: 1rem;">
						<strong>Escalation:</strong> <span style="color: \${item.escalation === 'RED' ? '#ef4444' : item.escalation === 'YELLOW' ? '#f59e0b' : '#10b981'}">\${item.escalation}</span>
					</div>
					<div style="margin-bottom: 1rem;">
						<strong>Easy Win:</strong> \${item.easy_win ? '⭐ Yes' : 'No'}
					</div>
					<div style="margin-bottom: 1rem;">
						<strong>ID:</strong> #\${item.id}
					</div>
					<div>
						<strong>Date:</strong> \${escapeHtml(date)}
					</div>
				</div>
			\`;
			
			modal.classList.add('active');
		}

		function closeDetailModal() {
			document.getElementById('detailModal').classList.remove('active');
		}

		function getBugSeriousness(item) {
			if (item.category !== 'bug') return '';
			const escalation = item.escalation || 'YELLOW';
			if (escalation === 'RED') return '!!!';
			if (escalation === 'YELLOW') return '!!';
			return '!';
		}

		function renderFeedbackCard(item, showSeriousness) {
			const isEasyWin = item.easy_win === 1;
			const date = new Date(item.created_at).toLocaleString();
			const category = item.category || 'other';
			const sentiment = item.sentiment || 'neutral';
			const isBug = category === 'bug';
			const seriousness = showSeriousness ? getBugSeriousness(item) : '';
			
			const bugColors = {
				RED: { bg: '#fee2e2', border: '#ef4444', text: '#991b1b' },
				YELLOW: { bg: '#fef3c7', border: '#f59e0b', text: '#92400e' },
				GREEN: { bg: '#d1fae5', border: '#10b981', text: '#065f46' },
			};
			const escalation = item.escalation || 'YELLOW';
			const colors = isBug ? bugColors[escalation] : { bg: 'white', border: '#e5e7eb', text: '#333' };
			
			const categoryLabels = {
				bug: '🐛 Bug',
				feature_request: '✨ Feature Request',
				review: '⭐ Review',
				other: '📋 Other'
			};
			
			const sentimentColors = {
				positive: '#10b981',
				negative: '#ef4444',
				neutral: '#6b7280'
			};

			return \`
				<div class="feedback-card \${isEasyWin ? 'easy-win' : ''} \${isBug ? 'bug-card' : ''}" 
					 style="background: \${colors.bg}; border-left: 4px solid \${colors.border}; cursor: pointer;"
					 onclick="showFeedbackDetail(\${item.id})">
					\${isEasyWin ? '<div class="easy-win-badge">⭐ Easy Win</div>' : ''}
					\${seriousness ? \`<div class="seriousness-badge">\${seriousness}</div>\` : ''}
					<div class="source-row">
						<span class="source-icon">\${getSourceIcon(item.source)}</span>
						<span class="source">\${escapeHtml(item.source)}</span>
						<span class="category-badge" style="background: \${sentimentColors[sentiment]}20; color: \${sentimentColors[sentiment]};">
							\${categoryLabels[category]}
						</span>
					</div>
					<div class="feedback-text">\${escapeHtml(item.message)}</div>
					<div class="blurb" style="color: \${colors.text};">\${escapeHtml(item.blurb)}</div>
					<div class="meta">
						<span class="id">#\${item.id}</span>
						<span class="date">\${escapeHtml(date)}</span>
					</div>
				</div>
			\`;
		}

		function getSourceIcon(source) {
			const lower = source.toLowerCase();
			if (lower.includes('jira')) return '🎫';
			if (lower.includes('dropbox') || lower.includes('drop box')) return '📦';
			if (lower.includes('support') || lower.includes('ticket')) return '🎟️';
			if (lower.includes('app store') || lower.includes('play store')) return '📱';
			if (lower.includes('review')) return '⭐';
			if (lower.includes('survey')) return '📊';
			if (lower.includes('email')) return '📧';
			return '📝';
		}

		function escapeHtml(text) {
			const div = document.createElement('div');
			div.textContent = text;
			return div.innerHTML;
		}
	</script>
</body>
</html>`;
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#039;');
}

function jsonResponse(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			'Content-Type': 'application/json',
			'Access-Control-Allow-Origin': '*',
		},
	});
}
