const express = require('express');
const cors = require('cors');
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { StrandAgentManager } = require('aws-strand-agents');
const winston = require('winston');
const { v4: uuidv4 } = require('uuid');

// Import agents
const CostIntelligenceAgent = require('../agents/cost-intelligence-agent');
const SecurityAgent = require('../agents/security-agent');
const PerformanceAgent = require('../agents/performance-agent');
const CustomerRelationshipAgent = require('../agents/customer-relationship-agent');
const SupportAgent = require('../agents/support-agent');
const IndustryIntelligenceAgent = require('../agents/industry-intelligence-agent');

// Import MCP clients
const AWAMCPClient = require('../mcp-clients/aws-mcp-client');
const SalesforceMCPClient = require('../mcp-clients/salesforce-mcp-client');
const KnowledgeBaseMCPClient = require('../mcp-clients/knowledge-base-mcp-client');

require('dotenv').config();

// Configure logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console()
  ]
});

class TAMOrchestrator {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3000;
    this.bedrockClient = new BedrockRuntimeClient({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        sessionToken: process.env.AWS_SESSION_TOKEN
      }
    });
    
    this.agentManager = new StrandAgentManager({
      bedrockClient: this.bedrockClient,
      modelId: process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20241022-v2:0'
    });

    this.agents = {};
    this.mcpClients = {};
    this.activeConversations = new Map();
    
    this.setupMiddleware();
    this.initializeAgents();
    this.initializeMCPClients();
    this.setupRoutes();
  }

  setupMiddleware() {
    this.app.use(cors());
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));
    
    // Request logging
    this.app.use((req, res, next) => {
      const requestId = uuidv4();
      req.requestId = requestId;
      logger.info(`${req.method} ${req.path}`, { requestId, ip: req.ip });
      next();
    });
  }

  async initializeAgents() {
    try {
      // Initialize each specialized agent
      this.agents.costIntelligence = new CostIntelligenceAgent({
        bedrockClient: this.bedrockClient,
        agentManager: this.agentManager,
        logger: logger
      });

      this.agents.security = new SecurityAgent({
        bedrockClient: this.bedrockClient,
        agentManager: this.agentManager,
        logger: logger
      });

      this.agents.performance = new PerformanceAgent({
        bedrockClient: this.bedrockClient,
        agentManager: this.agentManager,
        logger: logger
      });

      this.agents.customerRelationship = new CustomerRelationshipAgent({
        bedrockClient: this.bedrockClient,
        agentManager: this.agentManager,
        logger: logger
      });

      this.agents.support = new SupportAgent({
        bedrockClient: this.bedrockClient,
        agentManager: this.agentManager,
        logger: logger
      });

      this.agents.industryIntelligence = new IndustryIntelligenceAgent({
        bedrockClient: this.bedrockClient,
        agentManager: this.agentManager,
        logger: logger
      });

      // Initialize all agents
      for (const [name, agent] of Object.entries(this.agents)) {
        await agent.initialize();
        logger.info(`Initialized ${name} agent`);
      }

      logger.info('All agents initialized successfully');
    } catch (error) {
      logger.error('Error initializing agents:', error);
      throw error;
    }
  }

  async initializeMCPClients() {
    try {
      // Initialize MCP clients
      this.mcpClients.aws = new AWAMCPClient({
        serverUrl: process.env.AWS_MCP_SERVER_URL || 'http://localhost:8001',
        logger: logger
      });

      this.mcpClients.salesforce = new SalesforceMCPClient({
        serverUrl: process.env.SALESFORCE_MCP_SERVER_URL || 'http://localhost:8002',
        logger: logger
      });

      this.mcpClients.knowledgeBase = new KnowledgeBaseMCPClient({
        serverUrl: process.env.KNOWLEDGE_BASE_MCP_SERVER_URL || 'http://localhost:8003',
        logger: logger
      });

      // Connect all MCP clients
      for (const [name, client] of Object.entries(this.mcpClients)) {
        await client.connect();
        logger.info(`Connected to ${name} MCP server`);
      }

      // Provide MCP clients to agents
      for (const agent of Object.values(this.agents)) {
        agent.setMCPClients(this.mcpClients);
      }

      logger.info('All MCP clients initialized successfully');
    } catch (error) {
      logger.error('Error initializing MCP clients:', error);
      throw error;
    }
  }

  setupRoutes() {
    // Health check
    this.app.get('/api/health', (req, res) => {
      res.json({
        status: 'healthy',
        version: '2.0.0',
        timestamp: new Date().toISOString(),
        agents: Object.keys(this.agents),
        mcpClients: Object.keys(this.mcpClients)
      });
    });

    // Main intelligence endpoint
    this.app.post('/api/intelligence/analyze', async (req, res) => {
      try {
        const { accountId, query, context } = req.body;
        const conversationId = uuidv4();

        if (!accountId) {
          return res.status(400).json({ error: 'AWS Account ID is required' });
        }

        const analysis = await this.orchestrateAnalysis({
          accountId,
          query: query || 'Generate comprehensive TAM intelligence report',
          context,
          conversationId,
          requestId: req.requestId
        });

        res.json(analysis);
      } catch (error) {
        logger.error('Error in intelligence analysis:', error);
        res.status(500).json({ error: 'Internal server error', requestId: req.requestId });
      }
    });

    // Agent-specific endpoints
    this.app.post('/api/agents/cost/analyze', async (req, res) => {
      try {
        const result = await this.agents.costIntelligence.analyze(req.body);
        res.json(result);
      } catch (error) {
        logger.error('Cost analysis error:', error);
        res.status(500).json({ error: error.message });
      }
    });

    this.app.post('/api/agents/security/analyze', async (req, res) => {
      try {
        const result = await this.agents.security.analyze(req.body);
        res.json(result);
      } catch (error) {
        logger.error('Security analysis error:', error);
        res.status(500).json({ error: error.message });
      }
    });

    this.app.post('/api/agents/performance/analyze', async (req, res) => {
      try {
        const result = await this.agents.performance.analyze(req.body);
        res.json(result);
      } catch (error) {
        logger.error('Performance analysis error:', error);
        res.status(500).json({ error: error.message });
      }
    });

    this.app.post('/api/agents/customer-relationship/analyze', async (req, res) => {
      try {
        const result = await this.agents.customerRelationship.analyze(req.body);
        res.json(result);
      } catch (error) {
        logger.error('Customer relationship analysis error:', error);
        res.status(500).json({ error: error.message });
      }
    });

    this.app.post('/api/agents/support/analyze', async (req, res) => {
      try {
        const result = await this.agents.support.analyze(req.body);
        res.json(result);
      } catch (error) {
        logger.error('Support analysis error:', error);
        res.status(500).json({ error: error.message });
      }
    });

    this.app.post('/api/agents/industry-intelligence/analyze', async (req, res) => {
      try {
        const result = await this.agents.industryIntelligence.analyze(req.body);
        res.json(result);
      } catch (error) {
        logger.error('Industry intelligence analysis error:', error);
        res.status(500).json({ error: error.message });
      }
    });

    // Conversation management
    this.app.get('/api/conversations/:conversationId', (req, res) => {
      const conversation = this.activeConversations.get(req.params.conversationId);
      if (!conversation) {
        return res.status(404).json({ error: 'Conversation not found' });
      }
      res.json(conversation);
    });

    // MCP server status
    this.app.get('/api/mcp/status', async (req, res) => {
      const status = {};
      for (const [name, client] of Object.entries(this.mcpClients)) {
        status[name] = await client.getStatus();
      }
      res.json(status);
    });
  }

  async orchestrateAnalysis({ accountId, query, context, conversationId, requestId }) {
    const startTime = Date.now();
    logger.info(`Starting orchestrated analysis for account ${accountId}`, { conversationId, requestId });

    try {
      // Determine which agents to invoke based on the query
      const requiredAgents = this.determineRequiredAgents(query);
      
      // Execute agents in parallel where possible
      const agentPromises = requiredAgents.map(agentName => {
        const agent = this.agents[agentName];
        return agent.analyze({
          accountId,
          query,
          context,
          conversationId
        }).then(result => ({ [agentName]: result }));
      });

      const agentResults = await Promise.allSettled(agentPromises);
      
      // Combine results
      const combinedResults = {};
      const errors = [];

      agentResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          Object.assign(combinedResults, result.value);
        } else {
          errors.push({
            agent: requiredAgents[index],
            error: result.reason.message
          });
        }
      });

      // Generate final orchestrated insights using Bedrock
      const finalInsights = await this.generateOrchestratedInsights({
        accountId,
        query,
        agentResults: combinedResults,
        conversationId
      });

      const analysis = {
        conversationId,
        accountId,
        query,
        timestamp: new Date().toISOString(),
        processingTime: Date.now() - startTime,
        agentResults: combinedResults,
        orchestratedInsights: finalInsights,
        errors: errors.length > 0 ? errors : undefined
      };

      // Store conversation
      this.activeConversations.set(conversationId, analysis);

      // Clean up old conversations (keep last 100)
      if (this.activeConversations.size > 100) {
        const oldestKey = this.activeConversations.keys().next().value;
        this.activeConversations.delete(oldestKey);
      }

      logger.info(`Analysis completed for account ${accountId}`, { 
        conversationId, 
        requestId, 
        processingTime: analysis.processingTime,
        agentsInvoked: Object.keys(combinedResults).length
      });

      return analysis;

    } catch (error) {
      logger.error(`Analysis failed for account ${accountId}:`, error);
      throw error;
    }
  }

  determineRequiredAgents(query) {
    const queryLower = query.toLowerCase();
    const agents = [];

    // Always include certain agents for comprehensive analysis
    agents.push('costIntelligence', 'security', 'performance');

    // Context-specific agents
    if (queryLower.includes('cost') || queryLower.includes('spend') || queryLower.includes('optimization')) {
      if (!agents.includes('costIntelligence')) agents.push('costIntelligence');
    }

    if (queryLower.includes('security') || queryLower.includes('compliance') || queryLower.includes('risk')) {
      if (!agents.includes('security')) agents.push('security');
    }

    if (queryLower.includes('performance') || queryLower.includes('latency') || queryLower.includes('availability')) {
      if (!agents.includes('performance')) agents.push('performance');
    }

    if (queryLower.includes('customer') || queryLower.includes('relationship') || queryLower.includes('stakeholder')) {
      agents.push('customerRelationship');
    }

    if (queryLower.includes('support') || queryLower.includes('case') || queryLower.includes('incident')) {
      agents.push('support');
    }

    if (queryLower.includes('industry') || queryLower.includes('market') || queryLower.includes('competitive')) {
      agents.push('industryIntelligence');
    }

    // For comprehensive reports, include all agents
    if (queryLower.includes('comprehensive') || queryLower.includes('complete') || queryLower.includes('full')) {
      return ['costIntelligence', 'security', 'performance', 'customerRelationship', 'support', 'industryIntelligence'];
    }

    return [...new Set(agents)]; // Remove duplicates
  }

  async generateOrchestratedInsights({ accountId, query, agentResults, conversationId }) {
    const prompt = `
As the TAM Intelligence Orchestrator, analyze the following agent results and generate comprehensive insights for AWS Account ${accountId}.

Query: ${query}

Agent Results:
${JSON.stringify(agentResults, null, 2)}

Provide a comprehensive analysis that:
1. Synthesizes findings across all agents
2. Identifies key insights and patterns
3. Highlights critical issues requiring attention
4. Suggests strategic recommendations
5. Prioritizes actions by impact and urgency

Format the response as a structured JSON with:
- executiveSummary: Brief overview of account health and key findings
- keyInsights: Array of top 5 insights with supporting evidence
- criticalIssues: Urgent items requiring immediate attention
- strategicRecommendations: Long-term recommendations with ROI estimates
- nextActions: Specific actionable steps with timelines
- riskFactors: Potential risks and mitigation strategies
- confidenceScore: Overall confidence in the analysis (0-100)
`;

    try {
      const command = new InvokeModelCommand({
        modelId: process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify({
          anthropic_version: 'bedrock-2023-05-31',
          max_tokens: 4000,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        })
      });

      const response = await this.bedrockClient.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      
      // Try to parse the response as JSON, fallback to structured text
      try {
        return JSON.parse(responseBody.content[0].text);
      } catch {
        return {
          executiveSummary: responseBody.content[0].text,
          confidenceScore: 85
        };
      }

    } catch (error) {
      logger.error('Error generating orchestrated insights:', error);
      return {
        executiveSummary: 'Unable to generate orchestrated insights due to AI model error',
        error: error.message,
        confidenceScore: 0
      };
    }
  }

  async start() {
    try {
      // Ensure agents and MCP clients are initialized
      if (Object.keys(this.agents).length === 0) {
        await this.initializeAgents();
      }
      if (Object.keys(this.mcpClients).length === 0) {
        await this.initializeMCPClients();
      }

      this.app.listen(this.port, () => {
        logger.info(`🤖 TAM Intelligence Assistant v2.0 Orchestrator running on port ${this.port}`);
        logger.info(`🚀 Agent-based architecture with MCP integration`);
        logger.info(`🧠 Powered by Amazon Bedrock`);
        logger.info(`📊 Agents: ${Object.keys(this.agents).join(', ')}`);
        logger.info(`🔌 MCP Servers: ${Object.keys(this.mcpClients).join(', ')}`);
      });
    } catch (error) {
      logger.error('Failed to start orchestrator:', error);
      process.exit(1);
    }
  }

  async shutdown() {
    logger.info('Shutting down TAM Orchestrator...');
    
    // Disconnect MCP clients
    for (const client of Object.values(this.mcpClients)) {
      await client.disconnect();
    }
    
    // Cleanup agents
    for (const agent of Object.values(this.agents)) {
      await agent.cleanup();
    }
    
    process.exit(0);
  }
}

// Handle graceful shutdown
process.on('SIGTERM', async () => {
  if (orchestrator) {
    await orchestrator.shutdown();
  }
});

process.on('SIGINT', async () => {
  if (orchestrator) {
    await orchestrator.shutdown();
  }
});

// Start the orchestrator
const orchestrator = new TAMOrchestrator();
orchestrator.start().catch(error => {
  logger.error('Failed to start TAM Intelligence Assistant v2:', error);
  process.exit(1);
});

module.exports = TAMOrchestrator;
